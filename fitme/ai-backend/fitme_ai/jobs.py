"""任務排程：一次只跑一個生成任務（GPU 一次只放一份工作），其餘排隊。

輸入照片在任務結束後立刻刪除；生成結果保留 result_ttl_hours 後自動清除，也可以手動刪除。
"""
from __future__ import annotations

import io
import json
import queue
import shutil
import threading
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from PIL import Image

from .engine import Cancelled, CatVTONEngine, OutOfMemory


@dataclass
class Job:
    id: str
    cloth_type: str
    steps: int
    guidance: float
    seed: int
    status: str = "queued"  # queued / running / done / error / cancelled
    stage: str = "排隊中"
    step: int = 0
    total: int = 0
    error: str | None = None
    error_code: str | None = None  # oom / not_ready / bad_input / internal
    created: float = field(default_factory=time.time)
    started: float | None = None
    finished: float | None = None
    timings: dict[str, float] = field(default_factory=dict)
    peak_vram_gb: float | None = None
    size: list[int] | None = None
    mask_source: str = "auto"
    # 多件分階段：[{"type": "upper", "photo": "flat-lay"}, {"type": "lower", ...}]；第二階段以第一階段結果為人物照
    garments: list[dict[str, str]] = field(default_factory=list)
    stage_index: int = 0
    engine: str = ""
    cancel_requested: bool = False

    def public(self) -> dict[str, Any]:
        d = asdict(self)
        d.pop("cancel_requested")
        d["elapsed_s"] = round((self.finished or time.time()) - (self.started or self.created), 1) if self.started else 0
        return d


class JobManager:
    def __init__(self, engine: CatVTONEngine, jobs_dir: Path, max_queue: int = 4, ttl_hours: float = 6):
        self.engine = engine
        self.dir = jobs_dir
        self.dir.mkdir(parents=True, exist_ok=True)
        self.max_queue = max_queue
        self.ttl = ttl_hours * 3600
        self.jobs: dict[str, Job] = {}
        self.q: "queue.Queue[str]" = queue.Queue()
        self._stop = False
        self._worker = threading.Thread(target=self._loop, daemon=True, name="fitme-worker")
        self._worker.start()
        self._purge_old_dirs()

    # ---------- 提交 ----------
    def submit(self, person: bytes, cloth: bytes, mask: bytes | None, cloth_type: str, steps: int, guidance: float, seed: int,
               photo_type: str = "flat-lay", cloth2: bytes | None = None, cloth2_type: str | None = None, photo_type2: str = "flat-lay") -> Job:
        pending = sum(1 for j in self.jobs.values() if j.status in ("queued", "running"))
        if pending >= self.max_queue:
            raise OverflowError("排隊的任務太多，請稍後再試")
        garments = [{"type": cloth_type, "photo": photo_type}]
        if cloth2 is not None and cloth2_type:
            garments.append({"type": cloth2_type, "photo": photo_type2})
        job = Job(id=uuid.uuid4().hex[:12], cloth_type=cloth_type, steps=steps, guidance=guidance, seed=seed,
                  mask_source="app" if mask else ("none" if getattr(self.engine, "name", "") == "fashn-vton-1.5" else "auto"),
                  garments=garments, engine=getattr(self.engine, "name", "catvton"))
        d = self.dir / job.id
        d.mkdir()
        (d / "person.in").write_bytes(person)
        (d / "cloth.in").write_bytes(cloth)
        if cloth2 is not None:
            (d / "cloth2.in").write_bytes(cloth2)
        if mask:
            (d / "mask.in").write_bytes(mask)
        self.jobs[job.id] = job
        self.q.put(job.id)
        return job

    def cancel(self, job_id: str) -> Job | None:
        job = self.jobs.get(job_id)
        if not job:
            return None
        job.cancel_requested = True
        if job.status == "queued":
            self._finish(job, "cancelled")
        return job

    def delete(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if job and job.status == "running":
            self.cancel(job_id)
            return True
        self.jobs.pop(job_id, None)
        shutil.rmtree(self.dir / job_id, ignore_errors=True)
        return job is not None

    def result_path(self, job_id: str, kind: str = "result") -> Path | None:
        job = self.jobs.get(job_id)
        p = self.dir / job_id / f"{kind}.png"
        return p if job and job.status == "done" and kind in ("result", "person", "mask", "stage1") and p.exists() else None

    def queue_position(self, job_id: str) -> int:
        queued = [j for j in sorted(self.jobs.values(), key=lambda j: j.created) if j.status == "queued"]
        return next((i + 1 for i, j in enumerate(queued) if j.id == job_id), 0)

    # ---------- 執行 ----------
    def _finish(self, job: Job, status: str, error: str | None = None, code: str | None = None) -> None:
        job.status, job.finished = status, time.time()
        job.error, job.error_code = error, code
        job.stage = {"done": "生成完成", "cancelled": "已取消", "error": "失敗"}.get(status, job.stage)
        d = self.dir / job.id
        for f in ("person.in", "cloth.in", "cloth2.in", "mask.in"):  # 不保留原始照片
            (d / f).unlink(missing_ok=True)
        if status != "done":
            shutil.rmtree(d, ignore_errors=True)

    def _loop(self) -> None:
        while not self._stop:
            try:
                job_id = self.q.get(timeout=1)
            except queue.Empty:
                self._purge_expired()
                continue
            job = self.jobs.get(job_id)
            if not job or job.status != "queued":
                continue
            self._run(job)

    def _run(self, job: Job) -> None:
        d = self.dir / job.id
        job.status, job.started, job.stage = "running", time.time(), "準備照片"
        try:
            person = Image.open(io.BytesIO((d / "person.in").read_bytes()))
            cloths = [Image.open(io.BytesIO((d / f).read_bytes())) for f in ("cloth.in", "cloth2.in") if (d / f).exists()]
            mask = Image.open(io.BytesIO((d / "mask.in").read_bytes())) if (d / "mask.in").exists() else None
            person.load()
            for c in cloths:
                c.load()
        except Exception as e:  # noqa: BLE001
            return self._finish(job, "error", f"照片無法讀取：{e}", "bad_input")

        n = len(job.garments)
        labels = {"upper": "上衣", "lower": "褲子", "overall": "連身"}
        current, original, results = person, person, []
        try:
            for i, (g, cloth) in enumerate(zip(job.garments, cloths)):
                job.stage_index = i

                def on_step(k: int, total: int, i: int = i) -> None:
                    job.step, job.total = i * total + k, n * total

                def on_stage(s: str, i: int = i, g: dict = g) -> None:
                    job.stage = f"第 {i + 1}／{n} 階段：{labels.get(g['type'], g['type'])}・{s}" if n > 1 else s

                kw = {"photo_type": g.get("photo", "flat-lay")} if getattr(self.engine, "name", "") == "fashn-vton-1.5" else {}
                r = self.engine.run(current, cloth, mask if i == 0 else None, g["type"], job.steps, job.guidance, job.seed, on_step,
                                    lambda: job.cancel_requested, on_stage, **kw)
                results.append(r)
                current = r.image
                if job.cancel_requested:
                    return self._finish(job, "cancelled")
        except Cancelled:
            return self._finish(job, "cancelled")
        except OutOfMemory:
            return self._finish(job, "error", "GPU 記憶體不足。請關閉其他使用顯示卡的程式，或改用較低的解析度設定（--profile low）。", "oom")
        except Exception as e:  # noqa: BLE001
            return self._finish(job, "error", f"{type(e).__name__}: {e}", "internal")
        final = results[-1]
        final.image.save(d / "result.png")
        original.convert("RGB").resize(final.image.size).save(d / "person.png")
        results[0].mask.convert("L").save(d / "mask.png")
        if n > 1:
            results[0].image.save(d / "stage1.png")
        timings: dict[str, float] = {}
        for i, r in enumerate(results):
            for k, v in r.timings.items():
                timings[f"{k}" if n == 1 else f"stage{i + 1}_{k}"] = v
        peaks = [r.peak_vram_gb for r in results if r.peak_vram_gb is not None]
        job.timings, job.peak_vram_gb, job.size = timings, (max(peaks) if peaks else None), list(final.image.size)
        (d / "meta.json").write_text(json.dumps(job.public(), ensure_ascii=False))
        self._finish(job, "done")

    # ---------- 清理 ----------
    def _purge_expired(self) -> None:
        now = time.time()
        for j in list(self.jobs.values()):
            if j.finished and now - j.finished > self.ttl:
                self.delete(j.id)

    def _purge_old_dirs(self) -> None:
        """重新啟動時刪掉上次留下的暫存（記憶體中的任務清單已不存在）"""
        for p in self.dir.iterdir():
            if p.is_dir():
                shutil.rmtree(p, ignore_errors=True)

    def clear_all(self) -> int:
        n = 0
        for j in list(self.jobs.values()):
            if j.status != "running":
                self.delete(j.id)
                n += 1
        return n

    def stop(self) -> None:
        self._stop = True

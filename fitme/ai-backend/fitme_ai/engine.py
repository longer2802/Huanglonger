"""CatVTON 推論引擎：呼叫官方 CatVTONPipeline 與 AutoMasker，模型載入一次後常駐記憶體。

進度：官方推論迴圈每完成一步會呼叫 tqdm 進度條的 update()，這裡換成會回報真實步數的進度條，
同時用來支援取消（取消時在下一步丟出例外中止迴圈）。不會產生任何假進度。
"""
from __future__ import annotations

import sys
import threading
import time
import types
from dataclasses import dataclass, field
from typing import Any, Callable

from PIL import Image

from .config import Settings
from .system import choose_device, choose_profile, _torch_info

CLOTH_TYPES = {"upper", "lower", "overall"}  # 官方 Demo 開放的三種遮罩類型


class Cancelled(Exception):
    pass


class OutOfMemory(Exception):
    pass


@dataclass
class RunResult:
    image: Image.Image
    person: Image.Image
    mask: Image.Image
    timings: dict[str, float] = field(default_factory=dict)
    peak_vram_gb: float | None = None


class CatVTONEngine:
    """state：not_loaded → loading → ready｜error｜no_device"""

    def __init__(self, s: Settings):
        self.s = s
        self.state = "not_loaded"
        self.error: str | None = None
        self.automask_error: str | None = None
        self.device: str | None = None
        self.profile: dict[str, Any] = {}
        self.load_seconds: float | None = None
        self._pipe = None
        self._masker = None
        self._mask_processor = None
        self._utils: Any = None
        self._lock = threading.Lock()

    @property
    def automask_ready(self) -> bool:
        return self._masker is not None

    def status(self) -> dict[str, Any]:
        return {"state": self.state, "error": self.error, "device": self.device, "profile": self.profile,
                "automask": self.automask_ready, "automask_error": self.automask_error, "load_seconds": self.load_seconds,
                "cloth_types": sorted(CLOTH_TYPES)}

    def load(self) -> None:
        with self._lock:
            if self.state in ("ready", "loading"):
                return
            self.state, self.error = "loading", None
        t0 = time.time()
        try:
            t = _torch_info()
            if not t.get("installed"):
                raise RuntimeError("尚未安裝 PyTorch，請先執行安裝腳本。")
            self.device = choose_device(self.s, t)
            self.profile = choose_profile(self.s, t, self.device)
            if self.device is None or self.profile.get("name") is None:
                self.state, self.error = "no_device", self.profile.get("reason")
                return
            code = self.s.catvton_code
            if not (code / "model" / "pipeline.py").exists():
                raise RuntimeError(f"找不到 CatVTON 官方程式碼：{code}，請先執行安裝腳本。")
            if str(code) not in sys.path:
                sys.path.insert(0, str(code))
            import torch
            from huggingface_hub import snapshot_download
            from diffusers.image_processor import VaeImageProcessor

            import utils as cat_utils  # 官方 utils.py
            from model.pipeline import CatVTONPipeline

            sub = {"mix": "mix-48k-1024", "vitonhd": "vitonhd-16k-512", "dresscode": "dresscode-16k-512"}[self.s.attn_version]
            from pathlib import Path

            local = Path(self.s.attn_repo)
            repo = str(local) if local.is_dir() else snapshot_download(self.s.attn_repo, allow_patterns=[f"{sub}/**", "DensePose/**", "SCHP/**"])
            dtype = cat_utils.init_weight_dtype(self.profile.get("dtype", "no"))
            self._pipe = CatVTONPipeline(
                base_ckpt=self.s.base_model, attn_ckpt=repo, attn_ckpt_version=self.s.attn_version,
                weight_dtype=dtype, use_tf32=self.device == "cuda", device=self.device,
            )
            self._utils = cat_utils
            self._mask_processor = VaeImageProcessor(vae_scale_factor=8, do_normalize=False, do_binarize=True, do_convert_grayscale=True)
            # 自動遮罩需要 detectron2（DensePose）；裝不起來時仍可用前端畫的遮罩
            try:
                torch.jit.script = lambda f: f  # 官方 app.py 的同一個處理：detectron2 匯入前需要
                from model.cloth_masker import AutoMasker

                import os

                self._masker = AutoMasker(densepose_ckpt=os.path.join(repo, "DensePose"), schp_ckpt=os.path.join(repo, "SCHP"), device=self.device)
            except Exception as e:  # noqa: BLE001
                self._masker = None
                self.automask_error = f"自動遮罩無法使用（{type(e).__name__}: {e}）。請在 App 內畫遮罩。"
            self.load_seconds = round(time.time() - t0, 1)
            self.state = "ready"
        except Exception as e:  # noqa: BLE001
            self.state, self.error = "error", f"{type(e).__name__}: {e}"

    def _size(self) -> tuple[int, int]:
        return int(self.profile["width"]), int(self.profile["height"])

    def auto_mask(self, person: Image.Image, cloth_type: str) -> Image.Image:
        if not self._masker:
            raise RuntimeError(self.automask_error or "自動遮罩尚未載入")
        person = self._utils.resize_and_crop(person.convert("RGB"), self._size())
        return self._masker(person, cloth_type)["mask"]

    def run(self, person: Image.Image, cloth: Image.Image, mask: Image.Image | None, cloth_type: str, steps: int, guidance: float,
            seed: int, on_step: Callable[[int, int], None], is_cancelled: Callable[[], bool], on_stage: Callable[[str], None]) -> RunResult:
        if self.state != "ready":
            raise RuntimeError(self.error or "模型尚未就緒")
        if cloth_type not in CLOTH_TYPES:
            raise ValueError(f"不支援的類型：{cloth_type}")
        import torch
        import model.pipeline as mp

        size = self._size()
        u = self._utils
        timings: dict[str, float] = {}
        person = u.resize_and_crop(person.convert("RGB"), size)
        cloth = u.resize_and_padding(cloth.convert("RGB"), size)
        t0 = time.time()
        if mask is not None:
            on_stage("使用 App 傳來的遮罩")
            m = u.resize_and_crop(mask.convert("L"), size)
            m = m.point(lambda v: 255 if v > 127 else 0)
        else:
            on_stage("自動建立服裝替換遮罩（DensePose＋SCHP）")
            m = self.auto_mask(person, cloth_type)
        timings["mask_s"] = round(time.time() - t0, 2)
        blurred = self._mask_processor.blur(m, blur_factor=9)  # 與官方 Demo 相同

        class StepBar:
            def __init__(self, total: int, **_: Any):
                self.total, self.n = total, 0
                on_step(0, total)

            def __enter__(self):
                return self

            def __exit__(self, *a: Any):
                return False

            def update(self, k: int = 1):
                self.n += k
                on_step(self.n, self.total)
                if is_cancelled():
                    raise Cancelled()

        if self.device == "cuda":
            torch.cuda.reset_peak_memory_stats()
        gen_device = "cuda" if self.device == "cuda" else "cpu"
        generator = torch.Generator(device=gen_device).manual_seed(seed) if seed >= 0 else None
        on_stage("CatVTON 生成中")
        original_tqdm = mp.tqdm
        mp.tqdm = types.SimpleNamespace(tqdm=StepBar)
        t1 = time.time()
        try:
            image = self._pipe(image=person, condition_image=cloth, mask=blurred, num_inference_steps=steps,
                               guidance_scale=guidance, height=size[1], width=size[0], generator=generator)[0]
        except Exception as e:
            if type(e).__name__ == "OutOfMemoryError" or "out of memory" in str(e).lower():
                if self.device == "cuda":
                    torch.cuda.empty_cache()
                raise OutOfMemory(str(e)) from e
            raise
        finally:
            mp.tqdm = original_tqdm
        timings["inference_s"] = round(time.time() - t1, 2)
        timings["per_step_s"] = round(timings["inference_s"] / max(1, steps), 2)
        peak = round(torch.cuda.max_memory_allocated() / 1e9, 2) if self.device == "cuda" else None
        return RunResult(image=image, person=person, mask=m, timings=timings, peak_vram_gb=peak)

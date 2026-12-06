"""FASHN VTON v1.5 推論引擎（V3.1 預設）。

- 模型：fashn-ai/fashn-vton-1.5（Apache-2.0，972M 參數 MMDiT，像素空間生成，輸出 576×864）。
- 免遮罩（segmentation-free）：不需要使用者畫遮罩或調整衣服位置，模型依人物照片＋商品照片直接重新生成穿好衣服的照片。
- 姿勢：DWPose（Apache-2.0，ONNX）。
- 人體解析 FashnHumanParser（SegFormer，NVIDIA 非商業授權）只有「商品照是模特兒穿著」時才需要；
  平拍商品照＋免遮罩模式完全不呼叫它，所以預設流程只用 Apache-2.0 元件。
- 進度：替換官方取樣迴圈的 tqdm，回報真實步數並支援取消。
"""
from __future__ import annotations

import threading
import time
from typing import Any, Callable

from PIL import Image

from .config import Settings
from .engine import Cancelled, OutOfMemory, RunResult
from .system import _torch_info, choose_device

CATEGORY = {"upper": "tops", "lower": "bottoms", "overall": "one-pieces"}
PHOTO_TYPES = {"flat-lay", "model"}


class FashnEngine:
    name = "fashn-vton-1.5"
    license = "FASHN VTON v1.5：Apache-2.0；DWPose：Apache-2.0；人體解析（只有模特兒穿著的商品照才用）：NVIDIA SegFormer 非商業授權"
    automask_ready = False  # 免遮罩，不需要
    automask_error = None

    def __init__(self, s: Settings):
        self.s = s
        self.state = "not_loaded"
        self.error: str | None = None
        self.device: str | None = None
        self.profile: dict[str, Any] = {}
        self.load_seconds: float | None = None
        self._pipe: Any = None
        self._lock = threading.Lock()

    def status(self) -> dict[str, Any]:
        return {"engine": self.name, "state": self.state, "error": self.error, "device": self.device, "profile": self.profile,
                "automask": False, "maskless": True, "load_seconds": self.load_seconds, "cloth_types": sorted(CATEGORY),
                "multi_garment": "sequential"}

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
            if self.device is None:
                self.state, self.error = "no_device", "沒有偵測到可用的 NVIDIA GPU。FASHN VTON 需要約 8 GB VRAM；沒有 GPU 時只能用 --allow-cpu 做很慢的流程驗證。"
                return
            gpus = t.get("gpus") or []
            vram = gpus[0]["vram_gb"] if gpus else None
            steps = {"cuda": 30, "mps": 20, "cpu": 20}[self.device]
            dtype = "bf16" if (gpus and gpus[0].get("bf16")) else "fp32"
            if self.device == "cpu":
                import torch

                try:  # 有 AVX512-BF16／AMX 的 CPU 用 bf16 快很多
                    if torch.ops.mkldnn._is_mkldnn_bf16_supported():
                        dtype = "bf16"
                except Exception:  # noqa: BLE001
                    pass
            note = None
            if self.device == "cuda" and vram is not None and vram < 7.5:
                note = f"這張顯示卡只有 {vram} GB VRAM，FASHN 官方建議約 8 GB，可能會記憶體不足。"
            if self.device == "mps":
                note = "Apple Silicon（MPS）為實驗性，不保證可以執行。"
            if self.device == "cpu":
                note = "只用 CPU：僅供驗證流程，一張可能要數分鐘以上。"
            if self.s.profile not in ("auto", "high", "medium", "low", "cpu-test"):
                raise ValueError(f"不支援的設定：{self.s.profile}")
            self.profile = {"name": f"fashn-{self.device}", "width": 576, "height": 864, "steps": steps, "dtype": dtype, "note": note}

            from pathlib import Path

            w = Path(self.s.fashn_weights)
            if not (w / "model.safetensors").exists():
                raise RuntimeError(f"找不到 FASHN VTON 權重：{w}，請先執行安裝腳本。")
            from fashn_vton import TryOnPipeline

            pipe = TryOnPipeline.__new__(TryOnPipeline)
            # 與官方 __init__ 相同，但不在啟動時載入人體解析模型（需要時才載入）
            import logging

            import torch
            from fashn_vton.preprocessing import AspectPreserveResize, ResizePad
            from fashn_vton.utils import setup_logger

            pipe.weights_dir = str(w.resolve())
            pipe.logger = setup_logger("TryOnPipeline", level=logging.WARNING)
            pipe.device = torch.device(self.device)
            pipe.inference_dtype = torch.bfloat16 if dtype == "bf16" else torch.float32
            pipe._validate_weights()
            pipe._setup_tryon_model()
            pipe._setup_pose_model()
            pipe.hp_model = None
            h, wd = pipe.tryon_model.input_shape
            pipe.pre_resize = AspectPreserveResize(target_size=(max(h, wd), max(h, wd)), mode="fit", backend="pil")
            pipe.resize_pad_fn = ResizePad((wd, h), backend="opencv")
            self._pipe = pipe
            self.load_seconds = round(time.time() - t0, 1)
            self.state = "ready"
        except Exception as e:  # noqa: BLE001
            self.state, self.error = "error", f"{type(e).__name__}: {e}"

    def _ensure_parser(self) -> None:
        if self._pipe.hp_model is None:
            self._pipe._setup_hp_model()

    def run(self, person: Image.Image, cloth: Image.Image, mask: Image.Image | None, cloth_type: str, steps: int, guidance: float,
            seed: int, on_step: Callable[[int, int], None], is_cancelled: Callable[[], bool], on_stage: Callable[[str], None],
            photo_type: str = "flat-lay") -> RunResult:
        if self.state != "ready":
            raise RuntimeError(self.error or "模型尚未就緒")
        if cloth_type not in CATEGORY:
            raise ValueError(f"不支援的類型：{cloth_type}")
        if photo_type not in PHOTO_TYPES:
            raise ValueError(f"不支援的商品照片類型：{photo_type}")
        import numpy as np
        import torch
        import fashn_vton.pipeline as fp

        pipe = self._pipe
        timings: dict[str, float] = {}
        if photo_type == "model":
            on_stage("載入人體解析（商品照是模特兒穿著）")
            self._ensure_parser()
        hp = pipe.hp_model
        if hp is None:
            # 平拍商品照＋免遮罩：官方流程不會用到人體解析結果，這裡給一個不會被讀取的替身，避免載入非商業授權的模型
            class _Unused:
                def predict(self, img: np.ndarray) -> np.ndarray:
                    return np.zeros(img.shape[:2], dtype=np.uint8)

            pipe.hp_model = _Unused()

        def tq(iterable: Any = None, total: int | None = None, **_: Any) -> Any:
            items = list(iterable)
            n = total or len(items)
            on_step(0, n)
            for i, x in enumerate(items):
                if is_cancelled():
                    raise Cancelled()
                yield x
                on_step(i + 1, n)

        if self.device == "cuda":
            torch.cuda.reset_peak_memory_stats()
        original = fp.tqdm
        fp.tqdm = tq
        on_stage("偵測姿勢並生成穿搭（FASHN VTON）")
        t1 = time.time()
        try:
            out = pipe(person_image=person.convert("RGB"), garment_image=cloth.convert("RGB"), category=CATEGORY[cloth_type],
                       garment_photo_type=photo_type, num_timesteps=steps, guidance_scale=guidance, seed=seed, segmentation_free=True)
        except Exception as e:
            if type(e).__name__ == "OutOfMemoryError" or "out of memory" in str(e).lower():
                if self.device == "cuda":
                    torch.cuda.empty_cache()
                raise OutOfMemory(str(e)) from e
            raise
        finally:
            fp.tqdm = original
            if hp is None:
                pipe.hp_model = None
        timings["inference_s"] = round(time.time() - t1, 2)
        timings["per_step_s"] = round(timings["inference_s"] / max(1, steps), 2)
        image = out.images[0]
        peak = round(torch.cuda.max_memory_allocated() / 1e9, 2) if self.device == "cuda" else None
        # 免遮罩：沒有遮罩，回傳全黑示意（App 不顯示）
        return RunResult(image=image, person=person.convert("RGB").resize(image.size), mask=Image.new("L", image.size, 0), timings=timings, peak_vram_gb=peak)

    def auto_mask(self, person: Image.Image, cloth_type: str) -> Image.Image:
        raise RuntimeError("FASHN VTON 是免遮罩模型，不需要遮罩")

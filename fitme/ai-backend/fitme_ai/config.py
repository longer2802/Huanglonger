"""設定：全部可用環境變數或命令列覆寫。預設只聽本機 127.0.0.1，不公開到網際網路。"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent          # ai-backend/
APP_ROOT = ROOT.parent                                  # fitme/


@dataclass
class Settings:
    host: str = os.getenv("FITME_HOST", "127.0.0.1")
    port: int = int(os.getenv("FITME_PORT", "8765"))
    data_dir: Path = Path(os.getenv("FITME_DATA", str(ROOT / "data")))
    # CatVTON 官方推論程式碼（install 腳本從官方 Hugging Face Space 下載到這裡）
    catvton_code: Path = Path(os.getenv("FITME_CATVTON_CODE", str(ROOT / "vendor" / "catvton")))
    # V3.1 預設 fashn（FASHN VTON v1.5，Apache-2.0，免遮罩）；catvton 為 V3.0 舊引擎（非商業）
    engine: str = os.getenv("FITME_ENGINE", "fashn")
    fashn_weights: Path = Path(os.getenv("FITME_FASHN_WEIGHTS", str(ROOT / "models" / "fashn")))
    base_model: str = os.getenv("FITME_BASE_MODEL", "booksforcharlie/stable-diffusion-inpainting")
    attn_repo: str = os.getenv("FITME_ATTN_REPO", "zhengchong/CatVTON")
    attn_version: str = os.getenv("FITME_ATTN_VERSION", "mix")
    # auto：依顯示卡自動決定；也可指定 high / medium / low / cpu-test
    profile: str = os.getenv("FITME_PROFILE", "auto")
    device: str = os.getenv("FITME_DEVICE", "auto")   # auto / cuda / mps / cpu
    allow_cpu: bool = os.getenv("FITME_ALLOW_CPU", "0") == "1"
    max_upload_mb: int = int(os.getenv("FITME_MAX_UPLOAD_MB", "12"))
    result_ttl_hours: float = float(os.getenv("FITME_RESULT_TTL_HOURS", "6"))
    max_queue: int = int(os.getenv("FITME_MAX_QUEUE", "4"))
    frontend_dir: Path = Path(os.getenv("FITME_FRONTEND", str(APP_ROOT / "dist")))
    dev_origins: list[str] = field(default_factory=lambda: [o for o in os.getenv("FITME_DEV_ORIGINS", "").split(",") if o])
    load_on_start: bool = os.getenv("FITME_LOAD_ON_START", "1") == "1"

    @property
    def jobs_dir(self) -> Path:
        return self.data_dir / "jobs"


# 推論設定檔：解析度（寬×高）、步數、精度；VRAM 不足時自動往下選
PROFILES = {
    "high": {"width": 768, "height": 1024, "steps": 50, "min_vram_gb": 10},
    "medium": {"width": 576, "height": 768, "steps": 40, "min_vram_gb": 7},
    "low": {"width": 384, "height": 512, "steps": 30, "min_vram_gb": 4.5},
    # CPU 只用來驗證流程能跑通：很慢（每張數分鐘到數十分鐘）
    "cpu-test": {"width": 384, "height": 512, "steps": 20, "min_vram_gb": 0},
}

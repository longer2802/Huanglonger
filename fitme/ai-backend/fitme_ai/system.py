"""運算環境檢查：作業系統、Python、CPU、RAM、GPU／VRAM、CUDA、PyTorch、硬碟、網路。

結論一律依實際偵測到的硬體；沒有 GPU 時不會宣稱可以正常執行。
"""
from __future__ import annotations

import os
import platform
import shutil
import socket
import sys
from typing import Any

from .config import PROFILES, Settings


def _ram_gb() -> float | None:
    try:
        import psutil

        return round(psutil.virtual_memory().total / 1e9, 1)
    except Exception:
        try:
            return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 1e9, 1)
        except Exception:
            return None


def _torch_info() -> dict[str, Any]:
    try:
        import torch
    except Exception as e:  # 未安裝 PyTorch
        return {"installed": False, "error": str(e)}
    info: dict[str, Any] = {"installed": True, "version": torch.__version__, "cuda_build": torch.version.cuda, "cuda_available": torch.cuda.is_available(), "mps_available": False, "gpus": []}
    try:
        info["mps_available"] = bool(getattr(torch.backends, "mps", None) and torch.backends.mps.is_available())
    except Exception:
        pass
    if torch.cuda.is_available():
        for i in range(torch.cuda.device_count()):
            p = torch.cuda.get_device_properties(i)
            free = None
            try:
                free, _ = torch.cuda.mem_get_info(i)
            except Exception:
                pass
            info["gpus"].append({
                "index": i, "name": p.name, "vram_gb": round(p.total_memory / 1e9, 1),
                "free_gb": round(free / 1e9, 1) if free else None,
                "compute_capability": f"{p.major}.{p.minor}",
                "bf16": bool(torch.cuda.is_bf16_supported()) if i == 0 else None,
            })
    return info


def _can_reach(host: str, port: int = 443, timeout: float = 3) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def choose_device(s: Settings, t: dict[str, Any]) -> str | None:
    if s.device != "auto":
        return s.device
    if t.get("cuda_available"):
        return "cuda"
    if t.get("mps_available"):
        return "mps"
    return "cpu" if s.allow_cpu else None


def choose_profile(s: Settings, t: dict[str, Any], device: str | None) -> dict[str, Any]:
    """依 VRAM 挑設定；bf16 需要 Ampere 以上，否則用 fp16；CPU 用 fp32。"""
    if device is None:
        return {"name": None, "reason": "沒有偵測到可用的 NVIDIA GPU（CUDA），無法以合理速度執行 CatVTON。"}
    if device == "cpu":
        p = dict(PROFILES["cpu-test"], name="cpu-test", dtype="no")
        p["reason"] = "只用 CPU：僅供驗證流程，生成一張可能要數分鐘到數十分鐘。"
        return p
    if device == "mps":
        p = dict(PROFILES["low"], name="low", dtype="no")
        p["reason"] = "Apple Silicon（MPS）：實驗性、未經本專案驗證，不保證能執行或結果正確。"
        return p
    gpu = t["gpus"][0]
    vram = gpu["vram_gb"]
    dtype = "bf16" if gpu.get("bf16") else "fp16"
    if s.profile != "auto":
        name = s.profile
    else:
        name = next((n for n in ("high", "medium", "low") if vram >= PROFILES[n]["min_vram_gb"]), None)
    if name is None:
        return {"name": None, "reason": f"GPU VRAM 只有 {vram} GB，低於最低需求約 4.5 GB。"}
    p = dict(PROFILES[name], name=name, dtype=dtype)
    p["reason"] = f"{gpu['name']}（{vram} GB VRAM），使用 {name} 設定、{dtype} 精度。"
    return p


def system_info(s: Settings, check_network: bool = False) -> dict[str, Any]:
    t = _torch_info()
    device = choose_device(s, t) if t.get("installed") else None
    disk = shutil.disk_usage(s.data_dir if s.data_dir.exists() else s.data_dir.parent)
    info: dict[str, Any] = {
        "os": f"{platform.system()} {platform.release()}",
        "machine": platform.machine(),
        "python": sys.version.split()[0],
        "cpu": platform.processor() or platform.machine(),
        "cpu_count": os.cpu_count(),
        "ram_gb": _ram_gb(),
        "disk_free_gb": round(disk.free / 1e9, 1),
        "torch": t,
        "device": device,
        "profile": choose_profile(s, t, device) if t.get("installed") else {"name": None, "reason": "尚未安裝 PyTorch。"},
        "catvton_code": s.catvton_code.exists(),
        "wsl": "microsoft" in platform.release().lower(),
    }
    if check_network:
        info["network"] = {"huggingface.co": _can_reach("huggingface.co")}
    return info


if __name__ == "__main__":  # python -m fitme_ai.system
    import json

    print(json.dumps(system_info(Settings(), check_network=True), ensure_ascii=False, indent=2))

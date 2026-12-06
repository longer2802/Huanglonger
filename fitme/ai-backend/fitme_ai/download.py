"""下載模型權重（全部免費、公開，來自 Hugging Face）。

python -m fitme_ai.download                 # V3.1 預設：FASHN VTON v1.5（Apache-2.0）＋DWPose（Apache-2.0）
python -m fitme_ai.download --catvton       # 另外下載 V3.0 的 CatVTON（CC BY-NC-SA 4.0，非商業）
python -m fitme_ai.download --catvton --code  # 只下載 CatVTON 程式碼
"""
from __future__ import annotations

import argparse
import os
import sys

from .config import Settings

# 固定版本：與 FitMe 測試時相同的官方 Space 版本
SPACE = "zhengchong/CatVTON"
SPACE_REVISION = "24a6952918a8c6168b89ae32ad61e7e447e3987b"
CODE_PATTERNS = ["model/**", "densepose/**", "utils.py", "resource/img/**"]
VAE = "stabilityai/sd-vae-ft-mse"


def fetch_code(s: Settings) -> None:
    from huggingface_hub import snapshot_download

    s.catvton_code.mkdir(parents=True, exist_ok=True)
    print(f"下載 CatVTON 官方程式碼（{SPACE}@{SPACE_REVISION[:7]}）→ {s.catvton_code}")
    snapshot_download(SPACE, repo_type="space", revision=SPACE_REVISION, allow_patterns=CODE_PATTERNS, local_dir=str(s.catvton_code))
    (s.catvton_code / "REVISION").write_text(SPACE_REVISION)


def fetch_weights(s: Settings) -> None:
    from huggingface_hub import snapshot_download

    sub = {"mix": "mix-48k-1024", "vitonhd": "vitonhd-16k-512", "dresscode": "dresscode-16k-512"}[s.attn_version]
    print(f"下載 CatVTON 權重（{s.attn_repo}：{sub}、DensePose、SCHP，約 1 GB）")
    snapshot_download(s.attn_repo, allow_patterns=[f"{sub}/**", "DensePose/**", "SCHP/**"])
    print(f"下載 Stable Diffusion inpainting 基礎模型（{s.base_model}，約 5 GB）")
    snapshot_download(s.base_model, allow_patterns=["*.json", "*.txt", "unet/*", "vae/*", "text_encoder/*", "tokenizer/*", "scheduler/*", "safety_checker/*", "feature_extractor/*"],
                      ignore_patterns=["*.ckpt", "*fp16*", "*.msgpack", "*.onnx*", "*.h5"])
    print(f"下載 VAE（{VAE}）")
    snapshot_download(VAE, allow_patterns=["*.json", "*.safetensors"])


FASHN_REPO = "fashn-ai/fashn-vton-1.5"
DWPOSE_REPO = "fashn-ai/DWPose"


def fetch_fashn(s: Settings) -> None:
    from huggingface_hub import hf_hub_download

    w = s.fashn_weights
    (w / "dwpose").mkdir(parents=True, exist_ok=True)
    print(f"下載 FASHN VTON v1.5 權重（{FASHN_REPO}，約 2 GB，Apache-2.0）→ {w}")
    hf_hub_download(FASHN_REPO, "model.safetensors", local_dir=str(w))
    print(f"下載 DWPose 姿勢模型（{DWPOSE_REPO}，約 350 MB，Apache-2.0）")
    for f in ("yolox_l.onnx", "dw-ll_ucoco_384.onnx"):
        hf_hub_download(DWPOSE_REPO, f, local_dir=str(w / "dwpose"))


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--catvton", action="store_true", help="另外下載 CatVTON（非商業）")
    ap.add_argument("--code", action="store_true", help="CatVTON 只下載程式碼")
    a = ap.parse_args()
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    s = Settings()
    try:
        if not a.catvton:
            fetch_fashn(s)
        else:
            fetch_code(s)
            if not a.code:
                fetch_weights(s)
    except Exception as e:  # noqa: BLE001
        print(f"下載失敗：{e}\n請確認網路連線後重新執行。", file=sys.stderr)
        sys.exit(1)
    print("完成。" + ("CatVTON 為 CC BY-NC-SA 4.0 授權，僅限個人非商業測試。" if a.catvton else "FASHN VTON v1.5 與 DWPose 為 Apache-2.0 授權。"))


if __name__ == "__main__":
    main()

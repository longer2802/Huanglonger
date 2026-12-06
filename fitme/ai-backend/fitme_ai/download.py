"""下載 CatVTON 官方推論程式碼與模型權重（全部免費、公開，來自 Hugging Face）。

python -m fitme_ai.download            # 程式碼＋權重
python -m fitme_ai.download --code     # 只下載程式碼

授權：CatVTON 程式碼與權重為 CC BY-NC-SA 4.0，僅限非商業用途。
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


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--code", action="store_true", help="只下載程式碼")
    a = ap.parse_args()
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    s = Settings()
    try:
        fetch_code(s)
        if not a.code:
            fetch_weights(s)
    except Exception as e:  # noqa: BLE001
        print(f"下載失敗：{e}\n請確認網路連線後重新執行。", file=sys.stderr)
        sys.exit(1)
    print("完成。CatVTON 為 CC BY-NC-SA 4.0 授權，僅限個人非商業測試。")


if __name__ == "__main__":
    main()

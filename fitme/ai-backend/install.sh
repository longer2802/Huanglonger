#!/usr/bin/env bash
# FitMe AI 主機 一鍵安裝（Linux / macOS / Windows WSL2）
# 只安裝免費開源軟體與模型；不需要任何付費帳號或 API 金鑰。
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"

echo "== FitMe AI 主機安裝 =="
echo "預設模型：FASHN VTON v1.5（Apache-2.0）。選用 CatVTON（CC BY-NC-SA 4.0，非商業）：FITME_WITH_CATVTON=1 ./install.sh"
command -v "$PY" >/dev/null || { echo "找不到 $PY，請先安裝 Python 3.10～3.12"; exit 1; }
"$PY" -c 'import sys; v=sys.version_info; sys.exit(0 if (3,9)<=v[:2]<=(3,12) else 1)' || { echo "需要 Python 3.9～3.12（建議 3.10 或 3.11）"; exit 1; }

[ -d .venv ] || "$PY" -m venv .venv
# shellcheck disable=SC1091
. .venv/bin/activate
python -m pip install -U pip wheel setuptools

if command -v nvidia-smi >/dev/null 2>&1; then
  echo "偵測到 NVIDIA 顯示卡：安裝 CUDA 版 PyTorch"
  nvidia-smi --query-gpu=name,memory.total --format=csv,noheader || true
  pip install torch torchvision --index-url "${TORCH_INDEX:-https://download.pytorch.org/whl/cu121}"
elif [ "$(uname -s)" = "Darwin" ]; then
  echo "macOS：安裝含 Apple Silicon（MPS）支援的 PyTorch。注意：MPS 為實驗性，不保證能執行。"
  pip install torch torchvision
else
  echo "沒有偵測到 NVIDIA 顯示卡：安裝 CPU 版 PyTorch（只能用 --allow-cpu 做很慢的流程測試）"
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
fi

pip install -r requirements.txt
if command -v nvidia-smi >/dev/null 2>&1; then pip install onnxruntime-gpu; else pip install onnxruntime; fi
# FASHN VTON v1.5 推論程式（Apache-2.0，官方 GitHub 固定版本）＋人體解析套件（只有模特兒穿著的商品照才會載入）
pip install --no-deps "fashn-vton @ git+https://github.com/fashn-AI/fashn-vton-1.5.git@7c0f10af3f91ad4048fe9729c470a13ef905d25a"
pip install --no-deps fashn-human-parser

echo "== 下載模型權重（FASHN 約 2.4 GB，只需一次）=="
export HF_HUB_DISABLE_TELEMETRY=1
python -m fitme_ai.download

if [ "${FITME_WITH_CATVTON:-0}" = "1" ]; then
  echo "== 選用：CatVTON（非商業）程式碼與權重（約 6 GB）=="
  python -m fitme_ai.download --catvton
  pip install --no-build-isolation --no-deps "git+https://github.com/facebookresearch/detectron2.git" || echo "detectron2 安裝失敗：CatVTON 自動遮罩不可用"
fi

if command -v npm >/dev/null 2>&1; then
  echo "== 建置 FitMe 網頁（由 AI 主機直接提供，手機同源連線）=="
  (cd .. && npm ci && npm run build)
else
  echo "沒有 Node.js：略過網頁建置。請安裝 Node.js 20 以上後在 fitme/ 執行 npm ci && npm run build"
fi

python -m fitme_ai.system || true
echo "安裝完成。執行 ./start.sh 啟動 AI 主機。"

#!/usr/bin/env bash
# FitMe AI 主機 一鍵安裝（Linux / macOS / Windows WSL2）
# 只安裝免費開源軟體與模型；不需要任何付費帳號或 API 金鑰。
set -euo pipefail
cd "$(dirname "$0")"
PY="${PYTHON:-python3}"

echo "== FitMe AI 主機安裝 =="
echo "CatVTON 授權：CC BY-NC-SA 4.0，僅限個人非商業測試。"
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
  echo "macOS：安裝含 Apple Silicon（MPS）支援的 PyTorch。注意：MPS 為實驗性，不保證能執行 CatVTON。"
  pip install torch torchvision
else
  echo "沒有偵測到 NVIDIA 顯示卡：安裝 CPU 版 PyTorch（只能用 --allow-cpu 做很慢的流程測試）"
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
fi

pip install -r requirements.txt

echo "== 下載 CatVTON 官方程式碼與模型權重（約 6 GB，只需一次）=="
export HF_HUB_DISABLE_TELEMETRY=1
python -m fitme_ai.download

echo "== 選用：安裝 detectron2（自動遮罩用；失敗也沒關係，可在 App 內手動畫遮罩）=="
if pip install --no-build-isolation --no-deps "git+https://github.com/facebookresearch/detectron2.git"; then
  echo "detectron2 安裝完成：可使用自動遮罩"
else
  echo "detectron2 安裝失敗（通常是缺少 C++ 編譯器）：自動遮罩不可用，請在 App 內手動畫遮罩"
fi

if command -v npm >/dev/null 2>&1; then
  echo "== 建置 FitMe 網頁（由 AI 主機直接提供，手機同源連線）=="
  (cd .. && npm ci && npm run build)
else
  echo "沒有 Node.js：略過網頁建置。請安裝 Node.js 20 以上後在 fitme/ 執行 npm ci && npm run build"
fi

python -m fitme_ai.system || true
echo "安裝完成。執行 ./start.sh 啟動 AI 主機。"

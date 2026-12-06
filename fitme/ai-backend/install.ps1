# FitMe AI 主機 一鍵安裝（Windows）。只安裝免費開源軟體與模型。
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "== FitMe AI 主機安裝 ==" -ForegroundColor Green
Write-Host "預設模型：FASHN VTON v1.5（Apache-2.0）。選用 CatVTON（非商業）：先設定 `$env:FITME_WITH_CATVTON=1"

$py = $null
foreach ($c in @("py -3.11", "py -3.10", "py -3.12", "python")) {
  try { & cmd /c "$c -c ""import sys; v=sys.version_info[:2]; sys.exit(0 if (3,9)<=v<=(3,12) else 1)""" 2>$null; if ($LASTEXITCODE -eq 0) { $py = $c; break } } catch {}
}
if (-not $py) { Write-Host "找不到 Python 3.10～3.12，請到 python.org 安裝（勾選 Add to PATH）" -ForegroundColor Red; exit 1 }
if (-not (Test-Path .venv)) { cmd /c "$py -m venv .venv" }
$vpy = ".\.venv\Scripts\python.exe"
& $vpy -m pip install -U pip wheel setuptools

if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
  nvidia-smi --query-gpu=name,memory.total --format=csv,noheader
  $idx = if ($env:TORCH_INDEX) { $env:TORCH_INDEX } else { "https://download.pytorch.org/whl/cu121" }
  & $vpy -m pip install torch torchvision --index-url $idx
} else {
  Write-Host "沒有偵測到 NVIDIA 顯示卡：安裝 CPU 版 PyTorch（只能用 --allow-cpu 做很慢的流程測試）" -ForegroundColor Yellow
  & $vpy -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
}
& $vpy -m pip install -r requirements.txt
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) { & $vpy -m pip install onnxruntime-gpu } else { & $vpy -m pip install onnxruntime }
& $vpy -m pip install --no-deps "fashn-vton @ git+https://github.com/fashn-AI/fashn-vton-1.5.git@7c0f10af3f91ad4048fe9729c470a13ef905d25a"
& $vpy -m pip install --no-deps fashn-human-parser

$env:HF_HUB_DISABLE_TELEMETRY = "1"
Write-Host "== 下載模型權重（FASHN 約 2.4 GB，只需一次）=="
& $vpy -m fitme_ai.download
if ($LASTEXITCODE -ne 0) { exit 1 }

if ($env:FITME_WITH_CATVTON -eq "1") {
  & $vpy -m fitme_ai.download --catvton
  & $vpy -m pip install --no-build-isolation --no-deps "git+https://github.com/facebookresearch/detectron2.git"
}

if (Get-Command npm -ErrorAction SilentlyContinue) {
  Push-Location ..; npm ci; npm run build; Pop-Location
} else { Write-Host "沒有 Node.js：略過網頁建置（安裝 Node.js 20+ 後在 fitme\ 執行 npm ci; npm run build）" -ForegroundColor Yellow }

& $vpy -m fitme_ai.system
Write-Host "安裝完成。雙擊 start.bat 啟動 AI 主機。" -ForegroundColor Green

@echo off
chcp 65001 >nul
rem 啟動 FitMe AI 主機（區域網路）。只給這台電腦用：start.bat --local
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (echo 請先執行 install.bat & pause & exit /b 1)
set HF_HUB_DISABLE_TELEMETRY=1
set ARGS=--lan
if "%1"=="--local" (set ARGS= & shift)
if exist certs\fitme.pem if exist certs\fitme-key.pem set ARGS=%ARGS% --cert certs\fitme.pem --key certs\fitme-key.pem
.venv\Scripts\python.exe -m fitme_ai %ARGS% %*
pause

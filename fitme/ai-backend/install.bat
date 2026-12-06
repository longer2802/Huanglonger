@echo off
chcp 65001 >nul
rem FitMe AI 主機 一鍵安裝（Windows 10/11＋NVIDIA 顯示卡）
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
pause

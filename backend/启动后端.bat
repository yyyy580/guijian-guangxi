@echo off
chcp 936 >nul
title 桂见广西 · 后端一键启动
cd /d "%~dp0"

echo ============================================
echo   桂见广西 后端一键启动（双击即可）
echo ============================================
echo.

rem 统一走 PowerShell 启动脚本：Key 输入隐藏、不打印任何 Key 片段
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-backend.ps1"

echo.
pause

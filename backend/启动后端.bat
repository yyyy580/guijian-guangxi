@echo off
chcp 936 >nul
title 桂见广西 · 后端一键启动
cd /d "%~dp0"

echo ============================================
echo   桂见广西 后端一键启动（双击即可）
echo ============================================
echo.

rem 部分网络无 IPv6 路由，强制 Java 走 IPv4，避免连智谱报 Network is unreachable
set "JAVA_TOOL_OPTIONS=-Djava.net.preferIPv4Stack=true"
set "LLM_PROVIDER=zhipu"
set "LLM_API_KEY="
set /p "LLM_API_KEY=请粘贴智谱 API Key（直接回车 = 演示模式）: "

if defined LLM_API_KEY (
    echo ==^> Key 已配置，将接入真实 AI
) else (
    echo ==^> 未配置 Key，进入演示模式
)

echo ==^> 首次启动编译需 1-2 分钟...
echo ==^> 成功标志：日志出现 Started GuijianApplication
echo ==^> 演示期间请保持打开：关闭本窗口 = 停止后端
echo.

call mvn spring-boot:run

echo.
echo ==^> 后端已退出。如启动失败，把上方日志最后一屏截图排查。
pause

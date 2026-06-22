@echo off
chcp 65001 >nul
title 深渊意志 · Abyss Will — 启动中...
cls

echo.
echo     █████╗ ██████╗ ██╗   ██╗███████╗███████╗
echo    ██╔══██╗██╔══██╗╚██╗ ██╔╝██╔════╝██╔════╝
echo    ███████║██████╔╝ ╚████╔╝ ███████╗███████╗
echo    ██╔══██║██╔══██╗  ╚██╔╝  ╚════██║╚════██║
echo    ██║  ██║██████╔╝   ██║   ███████║███████║
echo    ╚═╝  ╚═╝╚═════╝    ╚═╝   ╚══════╝╚══════╝
echo.
echo        ██╗    ██╗██╗██╗     ██╗
echo        ██║    ██║██║██║     ██║
echo        ██║ █╗ ██║██║██║     ██║
echo        ██║███╗██║██║██║     ██║
echo        ╚███╔███╔╝██║███████╗███████╗
echo         ╚══╝╚══╝ ╚═╝╚══════╝╚══════╝
echo.
echo    ╔══════════════════════════════════════╗
echo    ║    深 渊 意 志 · 桌 面 版            ║
echo    ║    Abyss Will · Desktop Edition      ║
echo    ╚══════════════════════════════════════╝
echo.

:: 检查 Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo    [错误] 未找到 Node.js，请先安装 Node.js
    echo    https://nodejs.org/
    pause
    exit /b 1
)

echo    [√] Node.js 已检测
echo    [•] 正在启动游戏服务器...

:: 启动服务器（后台运行）
start /B /MIN "" node "%~dp0server.js" >nul 2>nul

:: 等待服务器就绪
:wait_loop
timeout /t 1 /nobreak >nul
curl -s http://127.0.0.1:19998 >nul 2>nul
if %errorlevel% equ 0 goto server_ready
goto wait_loop

:server_ready
echo    [√] 服务器已就绪
echo    [•] 正在启动客户端...

:: 尝试 Edge app 模式，失败则用默认浏览器
start msedge --app=http://127.0.0.1:19998 --new-window --window-size=1200,820 2>nul
if %errorlevel% neq 0 (
    start chrome --app=http://127.0.0.1:19998 --new-window --window-size=1200,820 2>nul
)
if %errorlevel% neq 0 (
    start http://127.0.0.1:19998
)

echo    [√] 客户端已启动
echo.
echo    ═══════════════════════════════════════
echo    游戏运行中，关闭此窗口将停止服务器
echo    ═══════════════════════════════════════
echo.

:: 等待用户关闭
pause >nul

:: 清理
taskkill /F /FI "WINDOWTITLE eq 深渊意志*" >nul 2>nul
echo    服务器已停止

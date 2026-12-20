@echo off
setlocal
set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
cd /d "%~dp0"
echo Starting WebKick 3D dev server on http://localhost:5173 ...
npm.cmd run dev
pause


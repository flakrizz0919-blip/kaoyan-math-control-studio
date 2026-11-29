@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch-win.ps1" %*
exit /b %errorlevel%

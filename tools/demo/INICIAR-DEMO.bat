@echo off
setlocal
cd /d "%~dp0"
start "Glitch a Bordo Demo" cmd /c "python -m http.server 4174"
timeout /t 2 /nobreak >nul
start "" "http://localhost:4174/?demo=1"

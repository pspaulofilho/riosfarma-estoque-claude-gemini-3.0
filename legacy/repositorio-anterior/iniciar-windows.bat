@echo off
cd /d "%~dp0"
where python >nul 2>&1
if errorlevel 1 (
  echo Instale Python 3.10 ou superior e marque Add Python to PATH.
  pause
  exit /b 1
)
python backend\server.py
pause

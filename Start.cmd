@echo off
setlocal
cd /d "%~dp0"
set "PYTHONUTF8=1"
if exist "%~dp0..\02_speech\bin\speech.exe" for %%I in ("%~dp0..\02_speech") do set "QWEN_LOCAL_DIR=%%~fI"
if exist "%~dp0..\04_whisper_cache\hub" for %%I in ("%~dp0..\04_whisper_cache") do set "HF_HOME=%%~fI"
set "PY="
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
if not defined PY if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "PY=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined PY if exist "C:\Program Files\Python312\python.exe" set "PY=C:\Program Files\Python312\python.exe"
if not defined PY (
  where py >nul 2>nul
  if not errorlevel 1 set "PY=py -3"
)
if not defined PY set "PY=python"
%PY% -c "import fastapi,uvicorn,numpy,aiohttp,websockets,PIL,av" >nul 2>nul
if errorlevel 1 (
  echo Missing Python dependencies. See README.md for setup.
  start "" "%~dp0public\index.html"
  pause
  exit /b 1
)
set "OPEN_STAGE=1"
%PY% server.py
if errorlevel 1 pause

@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (
  echo Node.js 20.10 or newer is required.
  pause
  exit /b 1
)
if not exist ".env.local" copy /Y ".env.example" ".env.local" >nul
rem If the server is already running, just open it instead of starting a second copy.
powershell -NoProfile -Command "try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 'http://127.0.0.1:3210/api/public'; if($r.Content -match 'needsSetup'){ exit 0 } else { exit 1 } } catch { exit 1 }"
if not errorlevel 1 (
  start "" http://127.0.0.1:3210/
  echo.
  echo PureTown is already running. Opened http://127.0.0.1:3210/
  echo Close the existing server window first if you want to restart it.
  pause
  exit /b 0
)
set "PURETOWN_OPEN=1"
echo.
echo PureTown is starting at http://127.0.0.1:3210/
echo Keep THIS window open. Press Ctrl+C to stop the server.
echo.
node server.mjs
echo.
echo Server stopped.
pause

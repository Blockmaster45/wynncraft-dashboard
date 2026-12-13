@echo off
title Wynncraft Dashboard
cd /d "%~dp0"

rem Find Bun. First try the PATH, then the Freebuff copy.
set "BUN="
for /f "delims=" %%i in ('where bun 2^>nul') do if not defined BUN set "BUN=%%i"
if not defined BUN if exist "%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe" set "BUN=%LOCALAPPDATA%\Programs\@codebufffreebuff-desktop\resources\bun\bun.exe"

if not defined BUN (
  echo.
  echo Bun is not on this computer.
  echo Install it from https://bun.sh and run this file again.
  echo.
  pause
  exit /b 1
)

echo Starting the dashboard. Keep this window open.
echo Close this window to stop the server.
echo.
start "Wynncraft Dashboard server" "%BUN%" server.js
"%SystemRoot%\System32\timeout.exe" /t 2 /nobreak >nul
start "" http://127.0.0.1:5173
exit /b 0

@echo off
setlocal
title Build OmniWin 11 Emulator EXE (Windows 7/8/10/11)
echo ======================================================
echo   OmniWin 11 Emulator - Windows Installer Builder
echo   Publisher: RazifApps@Nasadef
echo   Targets: Windows 7 SP1 / 8 / 8.1 / 10 / 11 (x64 + ia32)
echo ======================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node.js 18+ LTS first.
  pause
  exit /b 1
)

echo [1/4] Installing web dependencies...
call npm install
if errorlevel 1 goto :fail

echo [2/4] Installing Electron 22 LTS & electron-builder (Win 7-11 compatible)...
call npm install --save-dev electron@22.3.27 electron-builder@^24.13.3
if errorlevel 1 goto :fail

echo [3/4] Building production web bundle...
call npm run build
if errorlevel 1 goto :fail

echo [4/4] Packaging NSIS Setup and Portable EXE...
call npx electron-builder --win nsis portable --x64 --ia32
if errorlevel 1 goto :fail

echo.
echo [SUCCESS] EXE installers generated inside "release\":
dir /b release\*.exe
pause
exit /b 0

:fail
echo.
echo [FAILED] Build encountered an error. Check logs above.
pause
exit /b 1

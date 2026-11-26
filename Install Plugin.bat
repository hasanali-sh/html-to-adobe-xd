@echo off
title Install HTML to XD Plugin
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [Error] Node.js is not installed. Download Node.js 18+ from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [Setup] Installing dependencies...
  call npm install --no-audit --no-fund
)

node scripts\make-icons.js
node scripts\install-plugin.js
pause

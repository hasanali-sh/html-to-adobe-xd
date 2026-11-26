@echo off
title HTML to XD - Local Engine
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [Error] Node.js is not installed. Download Node.js 18+ from https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [Setup] Installing dependencies for the first time...
  call npm install --no-audit --no-fund
  if %errorlevel% neq 0 (
    echo [Error] npm install failed.
    pause
    exit /b 1
  )
)

node engine\server.js
pause

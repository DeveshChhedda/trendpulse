@echo off
setlocal
cd /d "%~dp0"
title TrendPulse

rem 1) portable Node placed inside this folder (no admin rights needed)
set "NODE="
rem    searches every subfolder, so a double-nested zip extract still works
for /f "delims=" %%F in ('dir /b /s "%~dp0node.exe" 2^>nul') do if not defined NODE set "NODE=%%F"
rem 2) normal install (also works right after installing, before PATH refreshes)
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE where node >nul 2>nul && set "NODE=node"

if not defined NODE (
  echo.
  echo  Node.js was not found on this computer.
  echo.
  echo  Option A - you can install software:
  echo     Install the LTS version from https://nodejs.org, then double-click start.bat again.
  echo.
  echo  Option B - office laptop without admin rights:
  echo     1. Go to https://nodejs.org/en/download and download the "Windows Binary (.zip)" for x64.
  echo     2. Extract it INTO this TrendPulse folder. You will get a folder like node-v22.x.x-win-x64.
  echo     3. Double-click start.bat again.
  echo.
  start "" https://nodejs.org/en/download
  pause
  exit /b
)

if not exist .env copy .env.example .env >nul
echo Starting TrendPulse with %NODE% ...
start "" http://localhost:3000
"%NODE%" server.js
pause

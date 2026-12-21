@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed to stop TPC. & exit /b 1)
node scripts\demo.mjs stop
if errorlevel 1 pause

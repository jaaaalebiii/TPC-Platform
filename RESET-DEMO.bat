@echo off
setlocal
cd /d "%~dp0"
echo This deletes ONLY this extracted copy's synthetic TPC demo database, media and demo accounts.
echo Existing developer and production data will not be changed.
set /p "answer=Type RESET-DEMO to continue: "
if not "%answer%"=="RESET-DEMO" (echo Cancelled. & exit /b 0)
node scripts\demo-reset.mjs --confirmed
if errorlevel 1 pause

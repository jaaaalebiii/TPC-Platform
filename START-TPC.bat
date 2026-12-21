@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto missing_node
where npm >nul 2>nul || goto missing_node
node -e "const n=process.versions.node.split('.').map(Number); if(!((n[0]===22&&n[1]>=17)||n[0]===24))process.exit(1)" || goto wrong_node
where wsl >nul 2>nul || goto missing_wsl
wsl -d Ubuntu -- bash -lc "command -v curl >/dev/null && command -v tar >/dev/null && command -v python3 >/dev/null && command -v sha256sum >/dev/null" >nul 2>nul || goto missing_ubuntu
if not exist "node_modules\next\package.json" (
  echo Installing pinned TPC packages. This may take several minutes...
  call npm ci || goto failed
)
node scripts\demo.mjs start
if errorlevel 1 goto failed
exit /b 0
:missing_node
echo Node.js and npm are required. Install Node.js 22.17 or newer from https://nodejs.org/ then run this file again.
goto failed
:wrong_node
echo TPC requires Node.js 22.17+ or 24.x. Install a compatible version from https://nodejs.org/.
goto failed
:missing_wsl
echo Windows Subsystem for Linux is required. Open Windows Terminal and follow https://learn.microsoft.com/windows/wsl/install . Restart Windows if prompted.
goto failed
:missing_ubuntu
echo Ubuntu in WSL needs bash, curl, tar, python3 and sha256sum.
echo Install Ubuntu with: wsl --install -d Ubuntu
echo Open Ubuntu once to finish setup, then run: sudo apt update ^&^& sudo apt install curl tar python3 coreutils
goto failed
:failed
echo TPC was not started. Existing demo data was preserved.
pause
exit /b 1

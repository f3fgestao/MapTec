@echo off
title MapTec - servidor local (deixe esta janela aberta)
cd /d C:\@\MapTec
call node scripts\build.mjs --dev
start "" /min "C:\@\MapTec\scripts\abrir-admin-chrome.bat"
call npx.cmd wrangler pages dev dist --port 8788

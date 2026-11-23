@echo off
chcp 65001 >nul
title MapTec - deploy de TESTE
cd /d "C:\@\MapTec"
rem fecha wrangler que tenha ficado aberto de execucoes anteriores
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
set "B=%ProgramFiles%\Git\bin\bash.exe"
if not exist "%B%" set "B=%LocalAppData%\Programs\Git\bin\bash.exe"
if not exist "%B%" set "B=bash"
echo.
echo   Publicando no ambiente de TESTE (o site oficial nao muda)...
echo.
"%B%" -lc "set -a; . ./.env; set +a; npm run deploy:testes"
echo.
echo   Fim. Procure acima o link do teste (Deployment complete).
rem fecha o wrangler desta execucao para nao deixar a maquina lenta
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
pause

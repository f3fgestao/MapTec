@echo off
chcp 65001 >nul
title MapTec - deploy de PRODUCAO
color 4F
cd /d "C:\@\MapTec"
rem fecha wrangler que tenha ficado aberto de execucoes anteriores
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
echo.
echo   ATENCAO: isto publica no SITE OFICIAL www.maptec.com.br
echo.
set /p OK=  Digite S e Enter para publicar (qualquer outra coisa cancela): 
if /i not "%OK%"=="S" (echo   Cancelado. & pause & exit /b)
set "B=%ProgramFiles%\Git\bin\bash.exe"
if not exist "%B%" set "B=%LocalAppData%\Programs\Git\bin\bash.exe"
if not exist "%B%" set "B=bash"
echo.
"%B%" -lc "set -a; . ./.env; set +a; npm run deploy"
echo.
echo   Fim. Se apareceu Deployment complete, ja esta no ar em www.maptec.com.br
rem fecha o wrangler desta execucao para nao deixar a maquina lenta
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -match 'wrangler' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
pause

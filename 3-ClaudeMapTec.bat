@echo off
chcp 65001 >nul
title Claude - MapTec
color 1F
echo.
echo   Preparando o Claude MapTec...
echo.

rem 1) Destrava: fecha processos do Claude que ficaram presos
taskkill /F /IM claude.exe /T >nul 2>&1
timeout /t 2 >nul

rem 2) Garante que usa a assinatura da conta (sem chave de API)
set ANTHROPIC_API_KEY=

rem 3) Abre o VS Code direto na pasta do MapTec
start "" code "C:\@\maptec"

echo   Pronto! VS Code abrindo em C:\@\maptec
timeout /t 2 >nul
exit

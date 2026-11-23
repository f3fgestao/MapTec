@echo off
rem Cria o atalho "Painel F3F" na Area de Trabalho (abre o painel como aplicativo, sem abas).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0criar-atalho.ps1"
pause

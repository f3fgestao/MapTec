@echo off
rem Rode UMA vez (duplo clique). Liga os botoes do Painel F3F (aba Dev) aos programas deste PC.
rem Nao precisa de administrador: grava so no seu usuario.
reg add "HKCU\Software\Classes\f3f" /ve /d "URL:F3F Launcher" /f >nul
reg add "HKCU\Software\Classes\f3f" /v "URL Protocol" /d "" /f >nul
reg add "HKCU\Software\Classes\f3f\shell\open\command" /ve /d "\"%~dp0abrir.bat\" \"%%1\"" /f >nul
echo.
echo Pronto. Os botoes do Painel F3F ja podem abrir o Git Bash, a pasta e o Claude Code.
echo Para desligar depois: reg delete "HKCU\Software\Classes\f3f" /f
echo.
pause

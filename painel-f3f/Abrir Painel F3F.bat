@echo off
rem Abre o Painel F3F direto, como aplicativo. Use se nao quiser criar o atalho.
set "URL=https://claude.ai/artifact/S5xzURsKFLHYepoaH1hvgY"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" ( start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1280,900 & exit /b )
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" ( start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1280,900 & exit /b )
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" ( start "" "%LocalAppData%\Google\Chrome\Application\chrome.exe" --app=%URL% --window-size=1280,900 & exit /b )
start "" "%URL%"

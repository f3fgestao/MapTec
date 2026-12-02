@echo off
rem Abre programas do seu PC a partir dos botoes do Painel F3F (aba Dev).
rem So executa as acoes desta lista. Nada vindo da internet e executado como comando.
setlocal
set "A=%~1"
set "A=%A:f3f://=%"
set "A=%A:/=%"
set "PASTA=C:\@\MapTec"
set "GIT=C:\Program Files\Git"
if not exist "%GIT%\git-bash.exe" set "GIT=%LOCALAPPDATA%\Programs\Git"
if /i "%A%"=="pasta"   ( start "" explorer "%PASTA%" & exit /b )
if /i "%A%"=="codigo"  ( start "" code "%PASTA%" & exit /b )
if /i "%A%"=="gitbash" ( start "" "%GIT%\git-bash.exe" "--cd=%PASTA%" & exit /b )
if /i "%A%"=="status"  ( start "" "%GIT%\git-bash.exe" "--cd=%PASTA%" -c "git status --short; git log --oneline -3; exec bash" & exit /b )
if /i "%A%"=="claude"  ( start "" "%GIT%\git-bash.exe" "--cd=%PASTA%" -c "claude; exec bash" & exit /b )
if /i "%A%"=="testes"  ( start "" "%GIT%\git-bash.exe" "--cd=%PASTA%" -c "npm run deploy:testes; exec bash" & exit /b )
if /i "%A%"=="producao" ( start "" "%GIT%\git-bash.exe" "--cd=%PASTA%" -c "read -p 'Publicar no SITE OFICIAL www? Digite SIM: ' r; if test x$r = xSIM; then npm run deploy; else echo Cancelado.; fi; exec bash" & exit /b )
exit /b

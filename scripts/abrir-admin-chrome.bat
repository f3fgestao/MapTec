@echo off
timeout /t 12 /nobreak >nul
start "" chrome --profile-directory="Profile 1" http://localhost:8788/admin
exit

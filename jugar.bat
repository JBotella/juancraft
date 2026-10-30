@echo off
cd /d "%~dp0"
title JuanCraft - servidor (cierra esta ventana para parar)

rem Opcional: guardar las partidas en otra carpeta (quita "rem" y cambia la ruta).
rem set SAVES_DIR=C:\Users\%USERNAME%\OneDrive\JuanCraft\saves

rem Opcional: usar otro puerto si el 8080 está ocupado.
rem set PORT=8081

node server.js --app
pause

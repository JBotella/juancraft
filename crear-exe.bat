@echo off
cd /d "%~dp0"
title Juancraft - crear Juancraft.exe
rem Empaqueta el juego tal como esta ahora en dist\Juancraft\Juancraft.exe (y dist\Juancraft.zip).
rem Vuelve a ejecutarlo cada vez que cambies el codigo y quieras llevar la version nueva a otro PC.
node build-exe.js
pause

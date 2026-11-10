@echo off
cd /d "%~dp0"
title Juancraft - crear la version para Linux
rem Empaqueta el juego tal como esta ahora en dist\Juancraft-Linux (y dist\Juancraft-Linux.tar.gz).
rem El .tar.gz es lo que se lleva al Linux. Vuelve a ejecutarlo cada vez que cambies el codigo.
node build-linux.js
pause

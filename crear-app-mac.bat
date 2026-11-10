@echo off
cd /d "%~dp0"
title Juancraft - crear Juancraft.app para Mac
rem Empaqueta el juego tal como esta ahora en dist\Juancraft-Mac\Juancraft.app (y dist\Juancraft-Mac.zip).
rem El zip es lo que se lleva al Mac. Vuelve a ejecutarlo cada vez que cambies el codigo.
node build-mac.js
pause

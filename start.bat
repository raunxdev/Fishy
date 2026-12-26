@echo off
title Fishy Review
cd /d "%~dp0"
echo Starting Fishy Review at http://localhost:3001 ...
echo (Keep this window open while reviewing games. Close it to stop.)
echo.
start "" "http://localhost:3001"
node server/index.js
pause

@echo off
title Ops Dashboard
cd /d C:\ops-dashboard

echo.
echo  Starting Ops Dashboard...
echo  Open http://localhost:4000 in your browser
echo  Press Ctrl+C to stop
echo.

start "" http://localhost:4000
node server/index.js
pause
@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Natal das Criancas
where node >nul 2>nul || (echo Instale o Node.js 24: https://nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
node --env-file-if-exists=.env server.js
pause

@echo off
rem Arranca o EloTask todo no Docker (precisa do Docker Desktop aberto).
rem Na primeira vez constroi as imagens e carrega a base de dados (demora alguns minutos).
cd /d "%~dp0"
docker compose up -d --build --remove-orphans
docker compose ps
echo.
echo Abrir: http://localhost:8080
pause

@echo off
rem Mostra os registos e o estado da replicacao das duas bases de dados.
cd /d "%~dp0.."
echo ===== db1 =====
docker compose exec -T db1 sh < "%~dp0verificar.sh"
echo ===== db2 =====
docker compose exec -T db2 sh < "%~dp0verificar.sh"
pause

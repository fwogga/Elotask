@echo off
rem Prepara e arranca o EloTask no Docker (ver iniciar.ps1). Corre-se sempre assim,
rem tambem depois de um pull ou num PC novo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0iniciar.ps1"

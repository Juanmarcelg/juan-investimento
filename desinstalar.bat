@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "foreach($p in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){ Get-ChildItem -LiteralPath $p -Filter 'Finan*a Jeito Simples.lnk' -ErrorAction SilentlyContinue | Remove-Item }; Write-Host 'Atalhos removidos. Seus dados continuam na pasta dados.'"
echo.
pause

# Cria os atalhos do Finança Jeito Simples na área de trabalho e no menu Iniciar.
$ErrorActionPreference = "Stop"
$app = Split-Path -Parent $PSScriptRoot
$nome = "Finança Jeito Simples"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host ""
  Write-Host "Falta instalar o Node.js (é gratuito)." -ForegroundColor Yellow
  Write-Host "1. Baixe a versão LTS em https://nodejs.org e instale."
  Write-Host "2. Depois, dê dois cliques de novo em instalar.bat."
  Start-Process "https://nodejs.org"
  exit 1
}

if (-not (Test-Path (Join-Path $app ".env"))) {
  Copy-Item (Join-Path $app ".env.example") (Join-Path $app ".env")
}
if (-not (Test-Path (Join-Path $app "icones\icone.ico"))) {
  node (Join-Path $app "ferramentas\gerar-icones.js") | Out-Null
}

$sh = New-Object -ComObject WScript.Shell
$destinos = @([Environment]::GetFolderPath("Desktop"), [Environment]::GetFolderPath("Programs"))
foreach ($pasta in $destinos) {
  $lnk = $sh.CreateShortcut((Join-Path $pasta "$nome.lnk"))
  $lnk.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $lnk.Arguments = '"' + (Join-Path $app "abrir.vbs") + '"'
  $lnk.WorkingDirectory = $app
  $lnk.IconLocation = (Join-Path $app "icones\icone.ico") + ",0"
  $lnk.Description = "Suas finanças do jeito simples"
  $lnk.Save()
}

Write-Host ""
Write-Host "Pronto! O $nome foi instalado." -ForegroundColor Green
Write-Host "Abra pelo ícone na área de trabalho ou pelo menu Iniciar."
Write-Host "Não mova nem apague esta pasta: $app"

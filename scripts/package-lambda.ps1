# Compila el backend y arma build/lambda con dist/ + dependencias de producción.
# Terraform comprime esa carpeta y la sube a AWS Lambda.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$out = Join-Path $root 'build/lambda'

Write-Host '==> Compilando backend'
Push-Location $backend
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del backend' }
} finally {
  Pop-Location
}

Write-Host '==> Preparando paquete en build/lambda'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Force $out | Out-Null
Copy-Item (Join-Path $backend 'dist') $out -Recurse
Copy-Item (Join-Path $backend 'package.json') $out
Copy-Item (Join-Path $backend 'package-lock.json') $out

Push-Location $out
try {
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'Falló la instalación de dependencias de producción' }
} finally {
  Pop-Location
}

$sizeMb = [math]::Round(((Get-ChildItem $out -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "==> Paquete listo: $sizeMb MB sin comprimir (límite de Lambda: 250 MB)"

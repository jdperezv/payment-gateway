# Compila el frontend apuntando a /api (mismo dominio de CloudFront), lo sube a S3
# con cabeceras de caché adecuadas e invalida CloudFront.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root 'frontend'

Push-Location (Join-Path $root 'infra')
try {
  $bucket = terraform output -raw frontend_bucket
  $distribution = terraform output -raw cloudfront_distribution_id
  $appUrl = terraform output -raw app_url
} finally {
  Pop-Location
}

Write-Host '==> Compilando frontend'
Push-Location $frontend
try {
  $env:VITE_API_URL = '/api'
  npm run build
  if ($LASTEXITCODE -ne 0) { throw 'Falló la compilación del frontend' }
} finally {
  Remove-Item Env:VITE_API_URL -ErrorAction SilentlyContinue
  Pop-Location
}

$dist = Join-Path $frontend 'dist'

Write-Host "==> Subiendo a s3://$bucket"
# Archivos con hash en el nombre: caché de 1 año.
aws s3 sync $dist "s3://$bucket" --delete --exclude 'index.html' `
  --cache-control 'public, max-age=31536000, immutable'
if ($LASTEXITCODE -ne 0) { throw 'Falló la subida de assets' }

# index.html siempre se revalida para tomar el último deploy.
aws s3 cp (Join-Path $dist 'index.html') "s3://$bucket/index.html" `
  --cache-control 'no-cache' --content-type 'text/html; charset=utf-8'
if ($LASTEXITCODE -ne 0) { throw 'Falló la subida de index.html' }

Write-Host '==> Invalidando caché de CloudFront'
aws cloudfront create-invalidation --distribution-id $distribution --paths '/index.html' '/' | Out-Null

Write-Host "==> Frontend publicado en $appUrl"

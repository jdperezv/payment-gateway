# Despliegue completo: backend (Lambda) + infraestructura + base de datos + frontend.
# Requisitos: AWS CLI con credenciales, Terraform, Docker y infra/terraform.tfvars.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

& (Join-Path $PSScriptRoot 'package-lambda.ps1')

Write-Host '==> Aplicando infraestructura (Terraform)'
Push-Location (Join-Path $root 'infra')
try {
  terraform init -input=false
  if ($LASTEXITCODE -ne 0) { throw 'Falló terraform init' }
  terraform apply -input=false -auto-approve
  if ($LASTEXITCODE -ne 0) { throw 'Falló terraform apply' }
} finally {
  Pop-Location
}

& (Join-Path $PSScriptRoot 'init-db.ps1')
& (Join-Path $PSScriptRoot 'deploy-frontend.ps1')

Push-Location (Join-Path $root 'infra')
try {
  Write-Host ''
  Write-Host "App:     $(terraform output -raw app_url)"
  Write-Host "Swagger: $(terraform output -raw swagger_url)"
} finally {
  Pop-Location
}

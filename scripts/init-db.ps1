# Crea el esquema y carga el seed en RDS usando psql dentro de Docker (TLS obligatorio).
# Es idempotente: si las tablas ya existen, solo vuelve a aplicar el seed (ON CONFLICT DO NOTHING).
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$infra = Join-Path $root 'infra'
$sql = Join-Path $root 'database/init'

Push-Location $infra
try {
  $dbHost = terraform output -raw db_host
  $dbUser = terraform output -raw db_user
  $dbName = terraform output -raw db_name
  $env:PGPASSWORD = terraform output -raw db_password
} finally {
  Pop-Location
}

$psql = @(
  'run', '--rm',
  '-e', 'PGPASSWORD', '-e', 'PGSSLMODE=require',
  '-v', "${sql}:/sql:ro",
  'postgres:16-alpine',
  'psql', '-h', $dbHost, '-U', $dbUser, '-d', $dbName, '-v', 'ON_ERROR_STOP=1'
)

try {
  $exists = (docker @psql -tAc "SELECT to_regclass('public.products') IS NOT NULL").Trim()
  if ($exists -ne 't') {
    Write-Host '==> Creando esquema'
    docker @psql -f /sql/01_schema.sql
    if ($LASTEXITCODE -ne 0) { throw 'Falló la creación del esquema' }
  } else {
    Write-Host '==> El esquema ya existe'
  }

  Write-Host '==> Cargando seed de productos'
  docker @psql -f /sql/02_seed.sql
  if ($LASTEXITCODE -ne 0) { throw 'Falló el seed' }

  docker @psql -c 'SELECT name, stock FROM products ORDER BY name;'
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
}

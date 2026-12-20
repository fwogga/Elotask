# Prepara e arranca o EloTask no Docker. Pode correr-se sempre: depois de um pull, num PC
# novo ou só para arrancar. Faz, por esta ordem:
#   1. confirma que o Docker está ligado (e tenta abrir o Docker Desktop)
#   2. cria o .env com chaves aleatórias, se ainda não existir
#   3. constrói as imagens e arranca os contentores
#   4. espera pelas bases de dados e pela replicação
#   5. se as bases de dados forem de uma versão antiga, propõe repô-las
#   6. espera pela API e abre o browser
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# Registo de tudo o que aparece no ecrã, para ajudar se algo correr mal
$pastaLogs = Join-Path $PSScriptRoot 'scripts_teste\logs'
New-Item -ItemType Directory -Force -Path $pastaLogs | Out-Null
# Se a pasta dos registos não aceitar escrita, o registo vai para a pasta temporária do Windows
try { Start-Transcript -Path (Join-Path $pastaLogs 'iniciar.log') -Force | Out-Null }
catch { try { Start-Transcript -Path (Join-Path $env:TEMP 'elotask-iniciar.log') -Force | Out-Null } catch { } }

function Titulo($texto) { Write-Host ""; Write-Host "== $texto" -ForegroundColor Cyan }
function Ok($texto) { Write-Host "   $texto" -ForegroundColor Green }
function Aviso($texto) { Write-Host "   $texto" -ForegroundColor Yellow }
function Parar($texto) {
  Write-Host ""
  Write-Host "   $texto" -ForegroundColor Red
  Read-Host "Carregue em Enter para fechar"
  exit 1
}

# Corre um comando externo e devolve o texto, sem parar o script se ele falhar
function Correr([string[]]$argumentos) {
  $anterior = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $saida = & docker @argumentos 2>&1 | ForEach-Object { "$_" }
  $ErrorActionPreference = $anterior
  return @{ codigo = $LASTEXITCODE; texto = ($saida -join "`n") }
}

function Aleatorio([int]$bytes) {
  $b = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return $b
}

# --- 1. Docker ---------------------------------------------------------------
Titulo "1/6  Docker"
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Parar "O Docker não está instalado. Instale o Docker Desktop (https://www.docker.com/products/docker-desktop) e volte a correr este script."
}
if ((Correr @('info')).codigo -ne 0) {
  Aviso "O Docker Desktop não está ligado. A tentar abri-lo..."
  $caminhos = @("$env:ProgramFiles\Docker\Docker\Docker Desktop.exe", "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe")
  $exe = $caminhos | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($exe) { Start-Process $exe }
  $limite = (Get-Date).AddMinutes(3)
  while ((Correr @('info')).codigo -ne 0) {
    if ((Get-Date) -gt $limite) { Parar "O Docker não arrancou em 3 minutos. Abra o Docker Desktop à mão e volte a correr este script." }
    Start-Sleep -Seconds 5
  }
}
Ok "Docker ligado."

# --- 2. .env -----------------------------------------------------------------
Titulo "2/6  Ficheiro .env"
$envNovo = $false
if (Test-Path '.env') {
  Ok "Já existe; fica como está."
} else {
  $alfanumerico = { param($n) ([Convert]::ToBase64String((Aleatorio $n)) -replace '[+/=]', '') }
  $linhas = @(
    '# Gerado pelo iniciar.ps1. Nao vai para o GitHub. Guarde uma copia: sem ele,'
    '# as bases de dados ja criadas neste PC deixam de aceitar a ligacao.'
    "DB_PASSWORD=$(& $alfanumerico 24)"
    "DB_APP_PASSWORD=$(& $alfanumerico 24)"
    "REPLICACAO_PASSWORD=$(& $alfanumerico 24)"
    "JWT_SECRET=$(-join ((Aleatorio 48) | ForEach-Object { $_.ToString('x2') }))"
    "CHAMADAS_CHAVE=$([Convert]::ToBase64String((Aleatorio 32)))"
    "IA_API_KEY=$(& $alfanumerico 30)"
    '# Opcional: conta que envia os emails de recuperacao da palavra-passe'
    'SMTP_USER='
    'SMTP_PASS='
  )
  # ASCII e sem BOM, para o docker compose o ler bem
  [IO.File]::WriteAllLines((Join-Path $PSScriptRoot '.env'), $linhas, (New-Object Text.ASCIIEncoding))
  $envNovo = $true
  Ok "Criado com palavras-passe e chaves aleatórias."
}

# Bases de dados que já existam neste PC foram criadas com as palavras-passe do .env de então
$projeto = (Split-Path -Leaf $PSScriptRoot).ToLower()
$volumes = (Correr @('volume', 'ls', '-q', '--filter', "name=$($projeto)_dados1")).texto
if ($envNovo -and $volumes) {
  Aviso "Este PC já tem bases de dados do EloTask, criadas com outro .env."
  Aviso "Com o .env novo não é possível entrar nelas: é preciso repô-las."
  $resposta = Read-Host "   Repor as bases de dados com os dados de demonstração? Perde-se o que foi criado na aplicação. (S/N)"
  if ($resposta -notmatch '^[sS]') { Remove-Item '.env'; Parar "Nada foi alterado. Se tiver o .env antigo, ponha-o nesta pasta e corra o script outra vez." }
  Correr @('compose', 'down', '-v', '--remove-orphans') | Out-Null
  Ok "Bases de dados antigas apagadas."
}

# --- 3. Contentores ------------------------------------------------------------
function Arrancar {
  Titulo "3/6  Construir e arrancar os contentores (a primeira vez demora alguns minutos)"
  $ErrorActionPreference = 'Continue'
  & docker compose up -d --build --remove-orphans
  $codigo = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($codigo -ne 0) { Parar "O docker compose falhou (ver as mensagens acima)." }
  Ok "Contentores arrancados."
}

# --- 4. Bases de dados e replicação ------------------------------------------------
function EsperarBasesDeDados {
  Titulo "4/6  Bases de dados e replicação"
  $limite = (Get-Date).AddMinutes(6)
  do {
    if ((Get-Date) -gt $limite) { Parar "A replicação não terminou em 6 minutos. Veja: docker compose logs replicacao" }
    Start-Sleep -Seconds 5
    $estado = (Correr @('compose', 'ps', '-a', 'replicacao', '--format', '{{.State}}')).texto.Trim()
    Write-Host "   a aguardar... ($estado)"
  } while ($estado -ne 'exited')
  $saida = (Correr @('compose', 'ps', '-a', 'replicacao', '--format', '{{.Status}}')).texto
  if ($saida -match 'Exited \((\d+)\)' -and $Matches[1] -ne '0') {
    Aviso "A replicação terminou com erro: $saida"
  } else {
    Ok "db1 e db2 prontas e a copiar-se uma à outra."
  }
}

# --- 5. Versão das bases de dados -------------------------------------------------
# O 05_demonstracao.sql e o 06_cifrar.sql gravam a versão na tabela versao_bd; bases de dados mais antigas não a têm
$VersaoBd = 6
function BasesDeDadosAtuais {
  $r = Correr @('compose', 'exec', '-T', 'db1', 'sh', '-c', 'mysql -N -uroot -p$MYSQL_ROOT_PASSWORD elotask -e SELECT\ MAX\(versao\)\ FROM\ versao_bd')
  if ($r.codigo -ne 0) { return $false }
  $v = $r.texto -split "`n" | Where-Object { $_ -match '^\s*\d+\s*$' } | Select-Object -Last 1
  return ($null -ne $v -and [int]$v -ge $VersaoBd)
}

Arrancar
EsperarBasesDeDados
Titulo "5/6  Versão das bases de dados"
if (BasesDeDadosAtuais) {
  Ok "Estão atualizadas."
} else {
  Aviso "As bases de dados deste PC são de uma versão antiga do EloTask (ou de outro .env)."
  $resposta = Read-Host "   Repor com os dados de demonstração? Perde-se o que foi criado na aplicação. (S/N)"
  if ($resposta -notmatch '^[sS]') { Parar "As bases de dados ficaram como estavam; algumas páginas podem dar erro." }
  Correr @('compose', 'down', '-v', '--remove-orphans') | Out-Null
  Arrancar
  EsperarBasesDeDados
  if (-not (BasesDeDadosAtuais)) { Parar "Mesmo depois de repor, a base de dados continua numa versão antiga. Veja: docker compose logs db1" }
  Ok "Repostas e atualizadas."
}

# --- 6. HTTPS e API -----------------------------------------------------------------
# O contentor "certificados" gera o certificado na primeira vez; o Windows passa a confiar nele
# (Chrome e Edge usam a lista do Windows), por isso o browser não mostra aviso
function ConfiarCertificado {
  $ficheiro = Join-Path $PSScriptRoot 'certificados\gerados\autoridade.crt'
  if (-not (Test-Path $ficheiro)) { Aviso "Não encontrei o certificado HTTPS em certificados\gerados."; return }
  $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 $ficheiro
  if (Get-ChildItem Cert:\CurrentUser\Root | Where-Object { $_.Thumbprint -eq $cert.Thumbprint }) {
    Ok "O Windows já confia no certificado HTTPS do EloTask."
    return
  }
  Aviso "O Windows vai perguntar se instala o certificado ""EloTask - autoridade local"": responda Sim."
  try {
    Import-Certificate -FilePath $ficheiro -CertStoreLocation Cert:\CurrentUser\Root | Out-Null
    Ok "Certificado HTTPS instalado."
  } catch {
    Aviso "Certificado não instalado: o browser vai avisar. Abra https://localhost:8081 e https://localhost:8080 e escolha Avançar."
  }
}

Titulo "6/6  HTTPS e API"
ConfiarCertificado
# Os servidores arrancaram antes da replicação: reiniciar garante a ligação à BD já pronta
Correr @('compose', 'restart', 'servidor1', 'servidor2') | Out-Null
$limite = (Get-Date).AddMinutes(2)
while ($true) {
  # Só para saber se a API já responde (o certificado pode ainda não estar instalado)
  $ErrorActionPreference = 'Continue'
  & curl.exe -fsk -o NUL --max-time 5 'https://localhost:8081/api/health/database'
  $respondeu = ($LASTEXITCODE -eq 0)
  $ErrorActionPreference = 'Stop'
  if ($respondeu) { break }
  if ((Get-Date) -gt $limite) { Parar "A API não respondeu em 2 minutos. Veja: docker compose logs servidor1" }
  Start-Sleep -Seconds 3
}
Ok "API a responder."

& docker compose ps
Write-Host ""
Write-Host "EloTask pronto em https://localhost:8080" -ForegroundColor Green
Write-Host "Contas de demonstração (palavra-passe elotask123):"
Write-Host "   miguel.almeida@elotask.pt   (gestor do Grupo 09)"
Write-Host "   deuwer.rabelais@elotask.pt  (Grupo 09; também cassia.baptista e marlinda.congo)"
Write-Host "   admin@elotask.pt            (administrador: arquitetura e métricas)"
Start-Process 'https://localhost:8080'
Read-Host "Carregue em Enter para fechar"

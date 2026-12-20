# Teste de falha do backend: desliga o servidor que esta a responder, com 120 pedidos a correr
Set-Location (Join-Path $PSScriptRoot "..")
New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot "logs") | Out-Null
try { Start-Transcript -Path (Join-Path $PSScriptRoot "logs\testar_falha.log") -Force | Out-Null }
catch { try { Start-Transcript -Path (Join-Path $env:TEMP "elotask-testar_falha.log") -Force | Out-Null } catch { } }
$compose = Join-Path (Get-Location) "docker-compose.yml"
$url = "https://localhost:8081/api/health"
# Devolve o cabecalho X-Servidor (quem respondeu) ou nada se o pedido falhou
function Pedido {
    $cabecalhos = & curl.exe -fsk -o NUL -D - --max-time 5 $url 2>$null
    if ($LASTEXITCODE -ne 0) { return $null }
    foreach ($linha in $cabecalhos) { if ($linha -imatch '^X-Servidor:\s*(.+?)\s*$') { return $Matches[1] } }
    return ""
}
$ips = @{}
foreach ($s in "servidor1", "servidor2") {
    $id = (docker compose ps -q $s).Trim()
    $ips[$s] = (docker inspect -f "{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}" $id).Trim()
}
function Nome($x) {
    if (-not $x) { return "FALHOU" }
    $ultimo = ($x -split ",")[-1].Trim()
    foreach ($s in $ips.Keys) { if ($ultimo -like "$($ips[$s])*") { return $s } }
    return $x
}

Write-Host "===== ANTES =====" -ForegroundColor Cyan
docker compose ps --format "table {{.Service}}`t{{.Status}}"
$alvo = Nome (Pedido)
Write-Host "Pedido respondido por: $alvo"
if ($alvo -notlike "servidor*") { Write-Host "Nenhum servidor responde; arranca primeiro o Docker."; try { Stop-Transcript | Out-Null } catch { }; exit 1 }

Write-Host ""
Write-Host "===== FALHA: docker compose kill $alvo (com pedidos a correr) =====" -ForegroundColor Yellow
$job = Start-Job -ArgumentList $compose, $alvo { param($f, $s) Start-Sleep -Milliseconds 1000; docker compose -f $f kill $s 2>$null | Out-Null }
$ok = 0; $falhas = 0; $quem = @{}
for ($i = 0; $i -lt 120; $i++) {
    $r = Pedido
    if ($r) { $ok++; $n = Nome $r; $quem[$n] = 1 + [int]$quem[$n] } else { $falhas++ }
    Start-Sleep -Milliseconds 50
}
Receive-Job $job -Wait -ErrorAction SilentlyContinue 2>$null | Out-Null
Write-Host "Pedidos: $($ok + $falhas)  ok: $ok  falhados: $falhas"
$quem.GetEnumerator() | ForEach-Object { Write-Host "  $($_.Value) respondidos por $($_.Key)" }

Write-Host ""
Write-Host "===== RECUPERACAO: docker compose start $alvo =====" -ForegroundColor Green
$t0 = Get-Date
cmd /c "docker compose start $alvo >nul 2>&1"
$id = (docker compose ps -q $alvo).Trim()
do {
    Start-Sleep -Milliseconds 100
    docker exec $id node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>$null
} until ($LASTEXITCODE -eq 0 -or ((Get-Date) - $t0).TotalSeconds -gt 60)
Write-Host "$alvo a responder outra vez em $([math]::Round(((Get-Date) - $t0).TotalSeconds, 1)) s"

Write-Host ""
Write-Host "===== DEPOIS =====" -ForegroundColor Cyan
docker compose ps --format "table {{.Service}}`t{{.Status}}"
try { Stop-Transcript | Out-Null } catch { }

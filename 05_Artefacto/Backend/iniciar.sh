#!/usr/bin/env bash
# Prepara e arranca o EloTask no Docker em macOS ou Linux (o mesmo que iniciar.bat no Windows).
# Corre-se no Terminal, dentro da pasta Backend:   bash iniciar.sh
#   1. confirma que o Docker está ligado (no Mac tenta abrir o Docker Desktop)
#   2. cria o .env com chaves aleatórias, se ainda não existir
#   3. constrói as imagens e arranca os contentores
#   4. espera pelas bases de dados e pela replicação
#   5. se as bases de dados forem de uma versão antiga, propõe repô-las
#   6. espera pela API e abre o browser
set -u
cd "$(dirname "$0")" || exit 1

mkdir -p scripts_teste/logs
exec > >(tee scripts_teste/logs/iniciar.log) 2>&1

titulo() { printf '\n\033[36m== %s\033[0m\n' "$1"; }
ok()     { printf '   \033[32m%s\033[0m\n' "$1"; }
aviso()  { printf '   \033[33m%s\033[0m\n' "$1"; }
parar()  { printf '\n   \033[31m%s\033[0m\n' "$1"; exit 1; }
perguntar() { local r; read -r -p "   $1 (S/N) " r < /dev/tty; [[ "$r" == [sS]* ]]; }
aleatorio() { openssl rand -base64 48 | tr -d '/+=\n' | cut -c1-"$1"; }

# --- 1. Docker ---------------------------------------------------------------
titulo "1/6  Docker"
command -v docker >/dev/null 2>&1 || parar "O Docker não está instalado. Instale o Docker Desktop (https://www.docker.com/products/docker-desktop) e volte a correr este script."
if ! docker info >/dev/null 2>&1; then
  aviso "O Docker não está ligado. A tentar abri-lo..."
  [[ "$(uname)" == "Darwin" ]] && open -a Docker 2>/dev/null
  for _ in $(seq 1 36); do
    docker info >/dev/null 2>&1 && break
    sleep 5
  done
  docker info >/dev/null 2>&1 || parar "O Docker não arrancou em 3 minutos. Abra o Docker Desktop à mão e volte a correr este script."
fi
ok "Docker ligado."

# Nos Mac com chip Apple o MySQL 5.7 (só existe para Intel/AMD) precisa de emulação
if [[ "$(uname)" == "Darwin" && "$(sysctl -n hw.optional.arm64 2>/dev/null)" == "1" ]]; then
  aviso "Mac com chip Apple: a confirmar que o Docker consegue correr o MySQL 5.7 (Intel/AMD)..."
  if ! docker run --rm --platform linux/amd64 --entrypoint /bin/true mysql:5.7 >/dev/null 2>&1; then
    aviso "O Docker não consegue correr imagens Intel/AMD (exec format error)."
    if /usr/bin/arch -x86_64 /usr/bin/true 2>/dev/null; then
      aviso "No Docker Desktop: Settings > General > ligar 'Use Rosetta for x86_64/amd64 emulation on Apple Silicon',"
    else
      aviso "O Rosetta não está instalado neste Mac. No Docker Desktop: Settings > General >"
      aviso "DESLIGAR 'Use Rosetta for x86_64/amd64 emulation on Apple Silicon',"
    fi
    aviso "Apply & restart. Depois, nesta pasta:"
    aviso "   docker compose down -v"
    parar "e volte a correr:   bash iniciar.sh"
  fi
  ok "Emulação Intel/AMD a funcionar."
fi

# --- 2. .env -----------------------------------------------------------------
titulo "2/6  Ficheiro .env"
env_novo=0
if [[ -f .env ]]; then
  ok "Já existe; fica como está."
else
  umask 077
  cat > .env <<FIM
# Gerado pelo iniciar.sh. Nao vai para o GitHub. Guarde uma copia: sem ele,
# as bases de dados ja criadas neste computador deixam de aceitar a ligacao.
DB_PASSWORD=$(aleatorio 32)
DB_APP_PASSWORD=$(aleatorio 32)
REPLICACAO_PASSWORD=$(aleatorio 32)
JWT_SECRET=$(openssl rand -hex 48)
CHAMADAS_CHAVE=$(openssl rand -base64 32)
IA_API_KEY=$(aleatorio 40)
# Opcional: conta que envia os emails de recuperacao da palavra-passe
SMTP_USER=
SMTP_PASS=
FIM
  env_novo=1
  ok "Criado com palavras-passe e chaves aleatórias."
fi

# Bases de dados que já existam foram criadas com as palavras-passe do .env de então
projeto=$(basename "$PWD" | tr '[:upper:]' '[:lower:]')
if [[ $env_novo == 1 && -n "$(docker volume ls -q --filter "name=${projeto}_dados1")" ]]; then
  aviso "Este computador já tem bases de dados do EloTask, criadas com outro .env."
  aviso "Com o .env novo não é possível entrar nelas: é preciso repô-las."
  if ! perguntar "Repor as bases de dados com os dados de demonstração? Perde-se o que foi criado na aplicação."; then
    rm -f .env
    parar "Nada foi alterado. Se tiver o .env antigo, ponha-o nesta pasta e corra o script outra vez."
  fi
  docker compose down -v --remove-orphans >/dev/null 2>&1
  ok "Bases de dados antigas apagadas."
fi

# --- 3. Contentores ------------------------------------------------------------
arrancar() {
  titulo "3/6  Construir e arrancar os contentores (a primeira vez demora alguns minutos)"
  if ! docker compose up -d --build --remove-orphans; then
    echo
    echo "   Últimas linhas do db1:"
    docker compose logs --tail 40 db1
    parar "O docker compose falhou (ver as mensagens acima)."
  fi
  ok "Contentores arrancados."
}

# --- 4. Bases de dados e replicação ------------------------------------------------
esperar_bases_de_dados() {
  titulo "4/6  Bases de dados e replicação"
  local estado=""
  for _ in $(seq 1 72); do
    sleep 5
    estado=$(docker compose ps -a replicacao --format '{{.State}}' 2>/dev/null)
    echo "   a aguardar... ($estado)"
    [[ "$estado" == "exited" ]] && break
  done
  [[ "$estado" == "exited" ]] || parar "A replicação não terminou em 6 minutos. Veja: docker compose logs replicacao"
  if docker compose ps -a replicacao --format '{{.Status}}' | grep -q 'Exited (0)'; then
    ok "db1 e db2 prontas e a copiar-se uma à outra."
  else
    aviso "A replicação terminou com erro: docker compose logs replicacao"
  fi
}

# --- 5. Versão das bases de dados -------------------------------------------------
# O 05_demonstracao.sql e o 06_cifrar.sql gravam a versão na tabela versao_bd; bases de dados mais antigas não a têm
VERSAO_BD=6
bases_de_dados_atuais() {
  local v
  v=$(docker compose exec -T db1 sh -c 'mysql -N -uroot -p"$MYSQL_ROOT_PASSWORD" elotask -e "SELECT MAX(versao) FROM versao_bd"' 2>/dev/null | tail -1 | tr -dc '0-9')
  [[ -n "$v" && "$v" -ge "$VERSAO_BD" ]]
}

arrancar
esperar_bases_de_dados
titulo "5/6  Versão das bases de dados"
if bases_de_dados_atuais; then
  ok "Estão atualizadas."
else
  aviso "As bases de dados deste computador são de uma versão antiga do EloTask (ou de outro .env)."
  perguntar "Repor com os dados de demonstração? Perde-se o que foi criado na aplicação." \
    || parar "As bases de dados ficaram como estavam; algumas páginas podem dar erro."
  docker compose down -v --remove-orphans >/dev/null 2>&1
  arrancar
  esperar_bases_de_dados
  bases_de_dados_atuais || parar "Mesmo depois de repor, a base de dados continua numa versão antiga. Veja: docker compose logs db1"
  ok "Repostas e atualizadas."
fi

# --- 6. HTTPS e API -----------------------------------------------------------------
# O contentor "certificados" gera o certificado na primeira vez; no Mac, o sistema passa a confiar nele
confiar_certificado() {
  local ca=certificados/gerados/autoridade.crt
  [[ -f $ca ]] || { aviso "Não encontrei o certificado HTTPS em certificados/gerados."; return; }
  command -v security >/dev/null 2>&1 || { aviso "Para não ver o aviso do browser, instale $ca como certificado confiável."; return; }
  if security verify-cert -c certificados/gerados/servidor.crt -p ssl -s localhost >/dev/null 2>&1; then
    ok "O Mac já confia no certificado HTTPS do EloTask."
    return
  fi
  aviso "O Mac vai pedir a sua palavra-passe para confiar no certificado \"EloTask - autoridade local\"."
  if security add-trusted-cert -r trustRoot -k "$HOME/Library/Keychains/login.keychain-db" "$ca"; then
    ok "Certificado HTTPS instalado."
  else
    aviso "Certificado não instalado: o browser vai avisar. Abra https://localhost:8081 e https://localhost:8080 e escolha continuar."
  fi
}

titulo "6/6  HTTPS e API"
confiar_certificado
# Os servidores arrancaram antes da replicação: reiniciar garante a ligação à BD já pronta
docker compose restart servidor1 servidor2 >/dev/null 2>&1
for _ in $(seq 1 40); do
  curl -fsk -o /dev/null https://localhost:8081/api/health/database && break
  sleep 3
done
curl -fsk -o /dev/null https://localhost:8081/api/health/database || parar "A API não respondeu em 2 minutos. Veja: docker compose logs servidor1"
ok "API a responder."

docker compose ps
printf '\n\033[32mEloTask pronto em https://localhost:8080\033[0m\n'
echo "Contas de demonstração (palavra-passe elotask123):"
echo "   miguel.almeida@elotask.pt   (gestor do Grupo 09)"
echo "   deuwer.rabelais@elotask.pt  (Grupo 09; também cassia.baptista e marlinda.congo)"
echo "   admin@elotask.pt            (administrador: arquitetura e métricas)"
if command -v open >/dev/null 2>&1; then open https://localhost:8080
elif command -v xdg-open >/dev/null 2>&1; then xdg-open https://localhost:8080 >/dev/null 2>&1
fi

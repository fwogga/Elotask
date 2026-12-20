#!/bin/sh
# Gera, uma vez por computador, o certificado HTTPS dos dois balanceadores.
# Cria uma autoridade de certificação local, assina com ela o certificado de "localhost" e apaga logo
# a chave da autoridade: assim, mesmo instalada como confiável no Windows/Mac, não assina mais nada.
# Os ficheiros ficam em certificados/gerados (fora do Git). Para gerar outros, apagar essa pasta.
set -e
PASTA="${PASTA:-/certificados/gerados}"
mkdir -p "$PASTA"
cd "$PASTA"

if [ -s servidor.crt ] && [ -s servidor.key ] && [ -s autoridade.crt ]; then
  echo "Certificados HTTPS já existem"
  exit 0
fi

command -v openssl >/dev/null 2>&1 || apk add --no-cache openssl >/dev/null

openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 \
  -subj "/CN=EloTask - autoridade local" \
  -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
  -addext "keyUsage=critical,keyCertSign,cRLSign" \
  -keyout autoridade.key -out autoridade.crt 2>/dev/null

openssl req -newkey rsa:2048 -nodes -subj "/CN=localhost" \
  -keyout servidor.key -out servidor.csr 2>/dev/null

cat > extensoes.cnf <<'FIM'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:localhost,IP:127.0.0.1,DNS:balanceador-frontend,DNS:balanceador-backend
FIM

openssl x509 -req -sha256 -days 397 -in servidor.csr -CA autoridade.crt -CAkey autoridade.key \
  -CAcreateserial -extfile extensoes.cnf -out servidor.crt 2>/dev/null

rm -f autoridade.key autoridade.srl servidor.csr extensoes.cnf
chmod 644 autoridade.crt servidor.crt 2>/dev/null || true
chmod 600 servidor.key 2>/dev/null || true
echo "Certificados HTTPS gerados"

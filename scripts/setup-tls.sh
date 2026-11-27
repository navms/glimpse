#!/bin/zsh
set -euo pipefail
umask 077

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

env_file_value() {
  [ -f .env.local ] || return 0
  awk -F= -v key="$1" '$1==key { sub(/^[^=]*=/, ""); print; exit }' .env.local \
    | sed 's/^"//; s/"$//'
}

if [ -z "${GLIMPSE_TLS_DIR:-}" ]; then
  GLIMPSE_TLS_DIR="$(env_file_value GLIMPSE_TLS_DIR)"
fi
if [ -z "${GLIMPSE_HOSTNAME:-}" ]; then
  GLIMPSE_HOSTNAME="$(env_file_value GLIMPSE_HOSTNAME)"
fi
if [ -z "${GLIMPSE_PORT:-}" ]; then
  GLIMPSE_PORT="$(env_file_value GLIMPSE_PORT)"
fi

TLS_DIR="${GLIMPSE_TLS_DIR:-$HOME/Library/Application Support/Glimpse/tls}"
TLS_DIR="${TLS_DIR/#\~/$HOME}"
FORCE_CA=0

for arg in "$@"; do
  case "$arg" in
    --refresh-leaf) ;;
    --force-ca) FORCE_CA=1 ;;
    *)
      echo "未知参数：$arg" >&2
      exit 2
      ;;
  esac
done

mkdir -p "$TLS_DIR"
chmod 700 "$TLS_DIR"

RAW_HOST="${GLIMPSE_HOSTNAME:-$(scutil --get LocalHostName 2>/dev/null || hostname -s)}"
RAW_HOST="${RAW_HOST%.local}"
HOSTNAME="${RAW_HOST}.local"

IP_LIST="$(ifconfig 2>/dev/null | awk '/inet / && $2 != "127.0.0.1" { print $2 }' | sort -u)"

SAN="DNS:${HOSTNAME},DNS:localhost,IP:127.0.0.1"
while IFS= read -r ip; do
  [ -n "$ip" ] && SAN="${SAN},IP:${ip}"
done <<< "$IP_LIST"

if [ "$FORCE_CA" -eq 1 ]; then
  rm -f "$TLS_DIR/ca.pem" "$TLS_DIR/ca.key" "$TLS_DIR/ca.srl"
fi

if [ ! -f "$TLS_DIR/ca.pem" ] || [ ! -f "$TLS_DIR/ca.key" ]; then
  if [ -f "$TLS_DIR/ca.pem" ] || [ -f "$TLS_DIR/ca.key" ]; then
    echo "CA 文件不完整；如需重建请加 --force-ca（重建后手机要重新安装 CA）。" >&2
    exit 1
  fi

  CA_CONF="$(mktemp)"
  cat > "$CA_CONF" <<'EOF'
[req]
distinguished_name = dn
x509_extensions = v3_ca
prompt = no

[dn]
CN = Glimpse Local CA

[v3_ca]
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
EOF

  openssl req -x509 -newkey rsa:3072 -sha256 -nodes \
    -keyout "$TLS_DIR/ca.key" \
    -out "$TLS_DIR/ca.pem" \
    -days 3650 \
    -config "$CA_CONF" >/dev/null 2>&1
  rm -f "$CA_CONF"

  chmod 600 "$TLS_DIR/ca.key"
  chmod 644 "$TLS_DIR/ca.pem"
  echo "已生成本地 CA：$TLS_DIR/ca.pem"
  echo "把 CA 装到 iPhone 后，浏览器才会显示绿锁、不受中间人影响。"
fi

NEED_LEAF=1
if [ "$FORCE_CA" -eq 0 ] \
  && [ -f "$TLS_DIR/server.pem" ] \
  && [ -f "$TLS_DIR/server.key" ] \
  && [ -f "$TLS_DIR/fullchain.pem" ] \
  && [ -f "$TLS_DIR/server.san" ] \
  && [ "$(cat "$TLS_DIR/server.san")" = "$SAN" ] \
  && openssl x509 -in "$TLS_DIR/server.pem" -noout -checkend 2592000 >/dev/null 2>&1; then
  NEED_LEAF=0
fi

if [ "$NEED_LEAF" -eq 1 ]; then
  CSR="$(mktemp)"
  EXT="$(mktemp)"

  cat > "$EXT" <<EOF
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature,keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = $SAN
EOF

  openssl req -new -newkey rsa:2048 -sha256 -nodes \
    -keyout "$TLS_DIR/server.key" \
    -out "$CSR" \
    -subj "/CN=$HOSTNAME" >/dev/null 2>&1

  openssl x509 -req \
    -in "$CSR" \
    -CA "$TLS_DIR/ca.pem" \
    -CAkey "$TLS_DIR/ca.key" \
    -CAcreateserial \
    -out "$TLS_DIR/server.pem" \
    -days 825 \
    -sha256 \
    -extfile "$EXT" >/dev/null 2>&1

  cat "$TLS_DIR/server.pem" "$TLS_DIR/ca.pem" > "$TLS_DIR/fullchain.pem"

  rm -f "$CSR" "$EXT"
  chmod 600 "$TLS_DIR/server.key"
  chmod 644 "$TLS_DIR/server.pem" "$TLS_DIR/fullchain.pem"
  printf '%s\n' "$SAN" > "$TLS_DIR/server.san"
  chmod 644 "$TLS_DIR/server.san"

  echo "已签发服务器证书：$HOSTNAME"
fi

openssl verify -CAfile "$TLS_DIR/ca.pem" "$TLS_DIR/server.pem" >/dev/null
chmod 600 "$TLS_DIR/ca.key" "$TLS_DIR/server.key"

echo ""
echo "TLS 目录：$TLS_DIR"
echo "访问地址：https://${HOSTNAME}:${GLIMPSE_PORT:-3443}"
echo "证书 SAN：$SAN"
echo "导出 CA 给 iPhone：./scripts/export-ca.sh"

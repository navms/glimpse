#!/bin/zsh
set -euo pipefail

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
if [ -z "${GLIMPSE_PORT:-}" ]; then
  GLIMPSE_PORT="$(env_file_value GLIMPSE_PORT)"
fi
if [ -z "${GLIMPSE_HOSTNAME:-}" ]; then
  GLIMPSE_HOSTNAME="$(env_file_value GLIMPSE_HOSTNAME)"
fi

TLS_DIR="${GLIMPSE_TLS_DIR:-$HOME/Library/Application Support/Glimpse/tls}"
TLS_DIR="${TLS_DIR/#\~/$HOME}"
OUT="${1:-$HOME/Desktop/glimpse-ca.crt}"

HOST="${GLIMPSE_HOSTNAME:-$(scutil --get LocalHostName 2>/dev/null || hostname -s)}"
case "$HOST" in
  *.*) ;;
  *) HOST="${HOST}.local" ;;
esac

if [ ! -f "$TLS_DIR/ca.pem" ]; then
  echo "找不到 CA：$TLS_DIR/ca.pem" >&2
  echo "先运行 ./scripts/setup-tls.sh" >&2
  exit 1
fi

cp "$TLS_DIR/ca.pem" "$OUT"
chmod 644 "$OUT"

echo "已导出 CA：$OUT"
echo "CA SHA-256 指纹：$(openssl x509 -in "$TLS_DIR/ca.pem" -noout -fingerprint -sha256 | sed 's/^.*=//')"
echo ""
echo "iPhone 安装步骤："
echo "  1. AirDrop 或邮件把 glimpse-ca.crt 发到 iPhone"
echo "  2. 设置 → 通用 → VPN 与设备管理 → 安装描述文件"
echo "  3. 设置 → 通用 → 关于本机 → 证书信任设置 → 打开 “Glimpse Local CA”"
echo ""
echo "完成后用 Safari 打开 https://${HOST}:${GLIMPSE_PORT:-3443}"
IP="$(ifconfig 2>/dev/null | awk '/inet / && $2 != "127.0.0.1" { print $2; exit }')"
[ -n "$IP" ] && echo "如果 .local 打不开，先用 https://${IP}:${GLIMPSE_PORT:-3443}"

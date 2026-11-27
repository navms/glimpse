#!/bin/zsh
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.navms.glimpse"
UID_NUM="$(id -u)"

if ! launchctl print "gui/$UID_NUM/$LABEL" >/dev/null 2>&1; then
  echo "Service $LABEL is not installed; run scripts/install-launchd.sh first." >&2
  exit 1
fi

cd "$PROJECT_DIR"

env_value() {
  [ -f .env.local ] || return 0
  awk -F= -v key="$1" '$1==key { sub(/^[^=]*=/, ""); print; exit }' .env.local \
    | sed 's/^"//; s/"$//'
}

PORT="$(env_value GLIMPSE_PORT)"
PORT="${PORT:-3443}"
TLS_DIR="$(env_value GLIMPSE_TLS_DIR)"
TLS_DIR="${TLS_DIR:-$HOME/Library/Application Support/Glimpse/tls}"
TLS_DIR="${TLS_DIR/#\~/$HOME}"
CA="$TLS_DIR/ca.pem"

echo "Building production bundle..."
npm run build

launchctl kickstart -k "gui/$UID_NUM/$LABEL"

for _ in {1..30}; do
  if curl -sf --max-time 1 --cacert "$CA" \
    "https://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1; then
    echo "Redeployed $LABEL; https://127.0.0.1:${PORT}/healthz is up."
    echo "Logs: $HOME/Library/Logs/Glimpse/err.log"
    exit 0
  fi
  sleep 1
done

echo "Redeployed but https://127.0.0.1:${PORT}/healthz did not respond within 30s." >&2
echo "Check TLS files: $TLS_DIR" >&2
echo "Logs: $HOME/Library/Logs/Glimpse/err.log" >&2
exit 1

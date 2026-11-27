#!/bin/zsh
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"
LABEL="com.navms.glimpse"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
UID_NUM="$(id -u)"
BOOT_ERR="/tmp/glimpse-bootstrap.err"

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

if [ ! -f "$PLIST" ]; then
  echo "Service $LABEL is not installed. Run scripts/install-launchd.sh first." >&2
  exit 1
fi
if [ ! -f "$CA" ]; then
  echo "缺少 TLS CA：$CA；先运行 ./scripts/setup-tls.sh" >&2
  exit 1
fi

echo "Restarting $LABEL..."
launchctl bootout "gui/$UID_NUM/$LABEL" 2>/dev/null || true

# `bootout` can be asynchronous. Reloading the plist immediately after it
# returns sometimes fails with "Input/output error"; wait for the job to
# disappear and retry the bootstrap.
for _ in {1..20}; do
  if ! launchctl print "gui/$UID_NUM/$LABEL" >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done
sleep 1

for attempt in {1..5}; do
  if launchctl bootstrap "gui/$UID_NUM" "$PLIST" 2>"$BOOT_ERR"; then
    break
  fi
  echo "bootstrap attempt $attempt failed; retrying..." >&2
  sleep 1
done

if ! launchctl print "gui/$UID_NUM/$LABEL" >/dev/null 2>&1; then
  echo "Could not bootstrap $LABEL." >&2
  cat "$BOOT_ERR" >&2 2>/dev/null || true
  exit 1
fi

launchctl enable "gui/$UID_NUM/$LABEL" 2>/dev/null || true
launchctl kickstart -k "gui/$UID_NUM/$LABEL"

for _ in {1..30}; do
  if curl -sf --max-time 1 --cacert "$CA" \
    "https://127.0.0.1:${PORT}/healthz" >/tmp/glimpse-restart-status.json 2>/dev/null; then
    echo "Service is up."
    cat /tmp/glimpse-restart-status.json
    echo
    exit 0
  fi
  sleep 1
done

echo "Service restarted but https://127.0.0.1:${PORT}/healthz did not respond within 30s." >&2
echo "Check TLS files: $TLS_DIR" >&2
echo "Check: launchctl print gui/$UID_NUM/$LABEL" >&2
echo "Check: tail -n 40 $HOME/Library/Logs/Glimpse/err.log" >&2
exit 1

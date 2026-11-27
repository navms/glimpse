#!/bin/zsh
set -euo pipefail

LABEL="com.navms.glimpse"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="$(command -v node || true)"
if [ -z "$NODE_BIN" ]; then
  echo "node was not found in PATH" >&2
  exit 1
fi
NODE_DIR="$(dirname "$NODE_BIN")"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$HOME/Library/Logs/Glimpse"
UID_NUM="$(id -u)"

mkdir -p "$HOME/Library/LaunchAgents" "$LOG_DIR"
chmod +x \
  "$PROJECT_DIR/scripts/glimpse-service.sh" \
  "$PROJECT_DIR/scripts/restart.sh" \
  "$PROJECT_DIR/scripts/redeploy.sh" \
  "$PROJECT_DIR/scripts/uninstall-launchd.sh"

ENV_FILE="$PROJECT_DIR/.env.local"

env_file_value() {
  [ -f "$ENV_FILE" ] || return 0
  awk -F= -v key="$1" '$1==key { sub(/^[^=]*=/, ""); print; exit }' "$ENV_FILE" \
    | sed 's/^"//; s/"$//'
}

if [ -z "${GLIMPSE_TLS_DIR:-}" ]; then
  GLIMPSE_TLS_DIR="$(env_file_value GLIMPSE_TLS_DIR)"
fi
if [ -z "${GLIMPSE_NETWORKS_FILE:-}" ]; then
  GLIMPSE_NETWORKS_FILE="$(env_file_value GLIMPSE_NETWORKS_FILE)"
fi

TLS_DIR="${GLIMPSE_TLS_DIR:-$HOME/Library/Application Support/Glimpse/tls}"
TLS_DIR="${TLS_DIR/#\~/$HOME}"
NETWORKS="${GLIMPSE_NETWORKS_FILE:-$HOME/Library/Application Support/Glimpse/networks.json}"
NETWORKS="${NETWORKS/#\~/$HOME}"

if [ ! -f "$ENV_FILE" ]; then
  echo "缺少 $ENV_FILE；请先配置 GLIMPSE_ROOT。" >&2
  exit 1
fi
if ! grep -q '^GLIMPSE_SESSION_SECRET=' "$ENV_FILE" \
  || ! grep -q '^GLIMPSE_PASSWORD_HASH=' "$ENV_FILE"; then
  echo "缺少访问密码/会话密钥；先运行 ./scripts/secure-setup.sh" >&2
  exit 1
fi
if [ ! -f "$TLS_DIR/ca.pem" ] \
  || [ ! -f "$TLS_DIR/fullchain.pem" ] \
  || [ ! -f "$TLS_DIR/server.key" ]; then
  echo "缺少 TLS 证书；先运行 ./scripts/setup-tls.sh" >&2
  exit 1
fi
if [ ! -f "$NETWORKS" ]; then
  echo "提醒：还没有信任任何网络，非本机访问会被拒绝。" >&2
  echo "请在家里 WiFi 下运行 ./scripts/trust-network.sh home，" >&2
  echo "在手机热点下运行 ./scripts/trust-network.sh hotspot。" >&2
fi

echo "Building production bundle..."
cd "$PROJECT_DIR"
npm run build

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string>
    <string>$PROJECT_DIR/scripts/glimpse-service.sh</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$PROJECT_DIR</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <key>StandardOutPath</key>
  <string>$LOG_DIR/out.log</string>
  <key>StandardErrorPath</key>
  <string>$LOG_DIR/err.log</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>$NODE_DIR:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>NODE_ENV</key>
    <string>production</string>
    <key>NEXT_TELEMETRY_DISABLED</key>
    <string>1</string>
  </dict>
</dict>
</plist>
PLIST

plutil -lint "$PLIST" >/dev/null

launchctl bootout "gui/$UID_NUM/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$UID_NUM" "$PLIST"
launchctl enable "gui/$UID_NUM/$LABEL" 2>/dev/null || true
launchctl kickstart -k "gui/$UID_NUM/$LABEL"

PORT="$(env_file_value GLIMPSE_PORT)"
PORT="${PORT:-3443}"
CA="$TLS_DIR/ca.pem"

if /usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate 2>/dev/null | grep -q "enabled"; then
  NODE_FW="$(/usr/libexec/ApplicationFirewall/socketfilterfw --getappblocked "$NODE_BIN" 2>/dev/null || true)"
  if printf '%s' "$NODE_FW" | grep -qi "blocked"; then
    echo "防火墙提醒：当前 node 被 macOS 防火墙拦截，手机将连不上。" >&2
    echo "  sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add \"$NODE_BIN\"" >&2
    echo "  sudo /usr/libexec/ApplicationFirewall/socketfilterfw --unblockapp \"$NODE_BIN\"" >&2
  fi
fi

echo "Installed $LABEL"
echo "  plist: $PLIST"
echo "  logs:  $LOG_DIR/out.log, $LOG_DIR/err.log"
echo "  node:  $NODE_BIN"

for _ in {1..30}; do
  if curl -sf --max-time 1 --cacert "$CA" \
    "https://127.0.0.1:${PORT}/healthz" >/dev/null 2>&1; then
    echo "  health: https://127.0.0.1:${PORT}/healthz is up"
    exit 0
  fi
  sleep 1
done

echo "  warning: /healthz did not respond within 30s; check $LOG_DIR/err.log" >&2

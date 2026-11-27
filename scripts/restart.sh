#!/bin/zsh
set -euo pipefail

LABEL="com.navms.glimpse"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
UID_NUM="$(id -u)"
BOOT_ERR="/tmp/glimpse-bootstrap.err"

if [ ! -f "$PLIST" ]; then
  echo "Service $LABEL is not installed. Run scripts/install-launchd.sh first." >&2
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
  if curl -sf --max-time 1 http://127.0.0.1:3000/api/status >/tmp/glimpse-restart-status.json 2>/dev/null; then
    echo "Service is up."
    cat /tmp/glimpse-restart-status.json
    echo
    exit 0
  fi
  sleep 1
done

echo "Service restarted but /api/status did not respond within 30s." >&2
echo "Check: launchctl print gui/$UID_NUM/$LABEL" >&2
echo "Check: tail -n 40 $HOME/Library/Logs/Glimpse/err.log" >&2
exit 1

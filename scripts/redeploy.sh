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
echo "Building production bundle..."
npm run build

launchctl kickstart -k "gui/$UID_NUM/$LABEL"
echo "Redeployed $LABEL."
echo "Logs: $HOME/Library/Logs/Glimpse/err.log"

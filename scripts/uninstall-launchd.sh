#!/bin/zsh
set -euo pipefail

LABEL="com.navms.glimpse"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
rm -f "$PLIST"

echo "Uninstalled $LABEL."
echo "Logs are kept at $HOME/Library/Logs/Glimpse."

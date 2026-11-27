#!/bin/zsh
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

echo "[glimpse] starting from $PROJECT_DIR at $(date)"
echo "[glimpse] node: $(command -v node) $(node -v 2>/dev/null || true)"

export NODE_ENV=production

# If the archive lives on an external volume that mounts a little after
# login, give it up to a minute before starting the server. If it is still
# missing, start anyway: the app has its own missing-root state and a refresh.
if [ -f .env.local ]; then
  ROOT="$(awk -F= '/^GLIMPSE_ROOT=/{sub(/^[^=]*=/,""); print; exit}' .env.local 2>/dev/null || true)"
  ROOT="${ROOT%\"}"
  ROOT="${ROOT#\"}"
  ROOT="${ROOT/#\~/$HOME}"
  if [ -n "$ROOT" ] && [ ! -d "$ROOT" ]; then
    echo "[glimpse] waiting for GLIMPSE_ROOT=$ROOT"
    for _ in {1..12}; do
      [ -d "$ROOT" ] && break
      sleep 5
    done
    if [ ! -d "$ROOT" ]; then
      echo "[glimpse] GLIMPSE_ROOT still missing; starting anyway" >&2
    fi
  fi
fi

if [ ! -f .next/BUILD_ID ]; then
  echo "[glimpse] no production build found; running npm run build"
  npm run build
fi

exec node node_modules/next/dist/bin/next start -H 0.0.0.0 -p 3000

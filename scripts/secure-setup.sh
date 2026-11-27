#!/bin/zsh
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PROJECT_DIR"

ENV_FILE=".env.local"

if [ ! -f "$ENV_FILE" ]; then
  echo "没有找到 $ENV_FILE；请先按 README 配置 GLIMPSE_ROOT，再运行本脚本。" >&2
  exit 1
fi

echo "为 Glimpse 设置访问密码（至少 12 位；输入时不显示）。"
printf "密码: "
IFS= read -rs PW
echo
printf "再输一次: "
IFS= read -rs PW2
echo

if [ "$PW" != "$PW2" ]; then
  echo "两次输入不一致。" >&2
  exit 1
fi
if [ "${#PW}" -lt 12 ]; then
  echo "密码至少 12 位。" >&2
  exit 1
fi

HASH="$(printf '%s' "$PW" | node scripts/hash-password.mjs)"
SECRET="$(openssl rand -hex 32)"

CLEAN="$(mktemp "$ENV_FILE.clean.XXXXXX")"
OUT="$(mktemp "$ENV_FILE.new.XXXXXX")"
chmod 600 "$CLEAN" "$OUT"
trap 'rm -f "$CLEAN" "$OUT"' EXIT

grep -v -E '^(GLIMPSE_SESSION_SECRET|GLIMPSE_PASSWORD_HASH)=' "$ENV_FILE" > "$CLEAN" || true

{
  cat "$CLEAN"
  echo ""
  echo "GLIMPSE_SESSION_SECRET=$SECRET"
  echo "GLIMPSE_PASSWORD_HASH=$HASH"
} > "$OUT"

mv "$OUT" "$ENV_FILE"
rm -f "$CLEAN"
chmod 600 "$ENV_FILE"

echo ""
echo "已写入 $ENV_FILE（权限 600）。"
echo "会话密钥已轮换：所有已登录设备都需要重新登录。"
echo "下一步：./scripts/setup-tls.sh && ./scripts/restart.sh（或 ./scripts/redeploy.sh）"

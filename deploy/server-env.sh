#!/usr/bin/env bash
# Put the app's keys on the server and restart the app. Run from the laptop
# after deploy/server-setup.sh, and again whenever a key changes:
#
#   deploy/server-env.sh                                       # to root@vmiss
#   PLATFORM_OWNER_EMAIL=you@example.com deploy/server-env.sh  # also set the owner
#   PLATFORM_TIME_ZONE=Asia/Shanghai deploy/server-env.sh      # the owner's Usage times (default UTC)
#   DEPLOY_HOST=root@other deploy/server-env.sh
#
# Reads the Resend key from ~/.config/xiti/resend-key, and the Turnstile keys
# from Cloudflare with the token in $CF_API_TOKEN or
# ~/.config/xiti/cloudflare-token. They go into /etc/badminton/app.env over
# ssh and are never printed. AUTH_SECRET and other settings already there are
# kept.
set -euo pipefail

HOST="${DEPLOY_HOST:-root@vmiss}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RESEND_KEY_FILE="$HOME/.config/xiti/resend-key"

if [ ! -s "$RESEND_KEY_FILE" ]; then
  echo "No Resend key: save it to $RESEND_KEY_FILE (chmod 600)." >&2
  exit 1
fi

# Collect everything first, so a failure changes nothing on the server.
settings="RESEND_API_KEY=$(tr -d '[:space:]' <"$RESEND_KEY_FILE")"
if turnstile="$(uv run --quiet "$ROOT/deploy/infra.py" turnstile-keys)"; then
  settings+=$'\n'"$turnstile"
else
  echo "Warning: no Turnstile keys, so the app runs without the bot check." >&2
fi
if [ -n "${PLATFORM_OWNER_EMAIL:-}" ]; then
  settings+=$'\n'"PLATFORM_OWNER_EMAIL=$PLATFORM_OWNER_EMAIL"
fi
if [ -n "${PLATFORM_TIME_ZONE:-}" ]; then
  settings+=$'\n'"PLATFORM_TIME_ZONE=$PLATFORM_TIME_ZONE"
fi

echo "== Update /etc/badminton/app.env on $HOST: $(printf '%s\n' "$settings" | cut -d= -f1 | paste -sd ' ' -)"
# Replaces the lines for these settings and keeps every other line.
printf '%s\n' "$settings" | ssh "$HOST" 'set -euo pipefail
  f=/etc/badminton/app.env
  if [ ! -f "$f" ]; then echo "Run deploy/server-setup.sh first." >&2; exit 1; fi
  umask 077
  awk -F= '"'"'NR == FNR { if ($1 ~ /^[A-Z_]+$/) { keep[$1] = 1; lines[++n] = $0 } next }
    !($1 in keep) { print }
    END { for (i = 1; i <= n; i++) print lines[i] }'"'"' - "$f" >"$f.new"
  mv "$f.new" "$f"
  if systemctl is-active --quiet badminton; then systemctl restart badminton && echo "Restarted the app."; fi'
echo "== Done"

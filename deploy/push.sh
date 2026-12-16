#!/usr/bin/env bash
# Build the app, copy it to the server and restart it. Run from the laptop,
# after deploy/server-setup.sh and deploy/server-env.sh:
#
#   deploy/push.sh                            # to root@vmiss
#   DEPLOY_HOST=root@other deploy/push.sh
#
# Builds the committed code (HEAD) in a clean folder: changes that aren't
# committed are not shipped, and a running `npm run dev` is left alone.
# HEAD must have passed CI on main (waits while that run starts or runs). Needs the
# GitHub CLI (gh). In an emergency, DEPLOY_WITHOUT_CI=1 skips the check.
# Every build uses the same server-actions key, kept on this laptop in
# ~/.config/xiti/next-actions-key (made on first use; never commit it), so
# pages opened before a deploy keep working after it.
# The previous version stays in /opt/badminton/app.old for a rollback.
# The database in /var/lib/badminton is kept.
set -euo pipefail

HOST="${DEPLOY_HOST:-root@vmiss}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

COMMIT="$(git -C "$ROOT" rev-parse --short HEAD)"
if [ -n "$(git -C "$ROOT" status --porcelain)" ]; then
  echo "Note: changes that aren't committed are not shipped."
fi

# Deploys only a commit whose tests passed on main, so two pull requests that
# pass alone but break together never reach the server.
check_ci() {
  if [ "${DEPLOY_WITHOUT_CI:-}" = 1 ]; then
    echo "Note: CI check skipped (DEPLOY_WITHOUT_CI=1)."
    return
  fi
  if ! command -v gh >/dev/null; then
    echo "Checking CI needs the GitHub CLI (gh)." >&2
    exit 1
  fi
  local sha run id status conclusion tries=0
  sha="$(git -C "$ROOT" rev-parse HEAD)"
  git -C "$ROOT" fetch -q origin main
  if ! git -C "$ROOT" merge-base --is-ancestor "$sha" origin/main; then
    echo "$COMMIT is not on main. Deploy a commit that is merged and pushed to main." >&2
    exit 1
  fi
  # Right after a merge, GitHub takes a few seconds to start main's run.
  while :; do
    run="$(cd "$ROOT" && gh run list --workflow test.yml --branch main --event push --commit "$sha" \
      --limit 1 --json databaseId,status,conclusion --jq '.[] | "\(.databaseId) \(.status) \(.conclusion)"')"
    if [ -n "$run" ]; then break; fi
    if [ "$tries" -ge 12 ]; then
      echo "No CI run on main for $COMMIT after a minute. Check GitHub Actions." >&2
      exit 1
    fi
    if [ "$tries" = 0 ]; then echo "== Wait for CI on main to start ($COMMIT)"; fi
    tries=$((tries + 1))
    sleep 5
  done
  read -r id status conclusion <<<"$run"
  if [ "$status" != completed ]; then
    echo "== Wait for CI on main ($COMMIT)"
    (cd "$ROOT" && gh run watch "$id" --interval 10 >/dev/null) || true
    conclusion="$(cd "$ROOT" && gh run view "$id" --json conclusion --jq .conclusion)"
  fi
  if [ "$conclusion" != success ]; then
    echo "CI on main did not pass for $COMMIT ($conclusion). Not deploying." >&2
    echo "See: $(cd "$ROOT" && gh run view "$id" --json url --jq .url)" >&2
    exit 1
  fi
  echo "== CI passed on main for $COMMIT"
}
check_ci

# Next.js names each server action (Save, Join, ...) using this key, and makes a new
# random one per build when none is given. A page opened before a deploy then sends
# names the new version does not know, and its next tap fails. The key also seals
# values that pages send back, so it must stay secret.
KEY_FILE="${ACTIONS_KEY_FILE:-$HOME/.config/xiti/next-actions-key}"
if [ ! -s "$KEY_FILE" ]; then
  mkdir -p "$(dirname "$KEY_FILE")"
  (umask 077 && openssl rand -base64 32 >"$KEY_FILE")
  echo "Note: made a new server-actions key in $KEY_FILE. Pages open now need a reload once."
fi

echo "== Build commit $COMMIT"
mkdir "$STAGE/src" "$STAGE/out"
git -C "$ROOT" archive HEAD | tar -x -C "$STAGE/src"
if ! (cd "$STAGE/src" && npm ci --ignore-scripts --no-audit --no-fund >"$STAGE/build.log" 2>&1 &&
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$(cat "$KEY_FILE")" NEXT_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1 \
    npx next build >>"$STAGE/build.log" 2>&1); then
  tail -n 40 "$STAGE/build.log"
  exit 1
fi

# The standalone server, plus the browser files it doesn't copy by itself.
cp -R "$STAGE/src/.next/standalone/." "$STAGE/out/"
cp -R "$STAGE/src/.next/static" "$STAGE/out/.next/static"
if [ -d "$STAGE/src/public" ]; then cp -R "$STAGE/src/public" "$STAGE/out/public"; fi
mkdir "$STAGE/out/deploy"
cp "$STAGE/src/deploy/"{badminton.service,badminton-backup.service,badminton-backup.timer,backup.mjs} "$STAGE/out/deploy/"
echo "$COMMIT" >"$STAGE/out/VERSION"

echo "== Copy to $HOST ($(du -sh "$STAGE/out" | cut -f1))"
COPYFILE_DISABLE=1 tar -czf - --no-mac-metadata --no-xattrs --exclude '.DS_Store' -C "$STAGE/out" . |
  ssh "$HOST" 'set -e
    rm -rf /opt/badminton/app.new && mkdir -p /opt/badminton/app.new
    tar -xzf - --no-same-owner --warning=no-unknown-keyword -C /opt/badminton/app.new
    chmod -R a+rX,go-w /opt/badminton/app.new
    # Next.js keeps its cache here; the service may write only there and to its data.
    rm -rf /opt/badminton/app.new/.next/cache
    ln -s /var/cache/badminton /opt/badminton/app.new/.next/cache'

echo "== Switch versions and restart"
ssh "$HOST" 'bash -s' <<'REMOTE'
set -euo pipefail
cd /opt/badminton
if [ ! -x node/bin/node ] || [ ! -f /etc/badminton/app.env ]; then
  echo "Run deploy/server-setup.sh first." >&2
  exit 1
fi
for unit in badminton.service badminton-backup.service badminton-backup.timer; do
  install -m 644 "app.new/deploy/$unit" "/etc/systemd/system/$unit"
done
systemctl daemon-reload
rm -rf app.old
if [ -d app ]; then mv app app.old; fi
mv app.new app
systemctl enable --quiet badminton badminton-backup.timer
systemctl start badminton-backup.timer
systemctl restart badminton

up=""
for _ in $(seq 60); do
  if curl -fs -o /dev/null http://127.0.0.1:8100/login; then up=1; break; fi
  sleep 1
done
if [ -z "$up" ]; then
  echo "The app did not start. Last log lines:"
  journalctl -u badminton -n 40 --no-pager
  echo "To go back: rm -rf /opt/badminton/app && mv /opt/badminton/app.old /opt/badminton/app && systemctl restart badminton"
  exit 1
fi
echo "Running $(cat app/VERSION). Memory: $(systemctl show badminton -p MemoryCurrent --value | awk '{printf "%d MB", $1/1048576}')"
REMOTE
echo "== Done: https://bm.xiti.fyi"

#!/usr/bin/env bash
# Prepare the server for the app, once. Run from the laptop:
#
#   ssh root@vmiss 'bash -s' < deploy/server-setup.sh
#
# Then put the keys on the server with deploy/server-env.sh and ship the app
# with deploy/push.sh. Safe to run again. Leaves other services alone, doesn't
# touch the firewall and opens no port.
set -euo pipefail

# Debian's own Node.js is too old for the database built into Node.js 24.
NODE_VERSION=v24.24.0
# From https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
NODE_SHA256=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17

if [ "$(uname -m)" != x86_64 ]; then
  echo "This script installs the x86_64 build of Node.js; this server is $(uname -m)." >&2
  exit 1
fi

echo "== Node.js $NODE_VERSION in /opt/badminton/node"
install -d -m 755 /opt/badminton # code and Node.js, owned by root
if [ "$(/opt/badminton/node/bin/node --version 2>/dev/null)" != "$NODE_VERSION" ]; then
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL -o "$tmp/node.tar.xz" "https://nodejs.org/dist/$NODE_VERSION/node-$NODE_VERSION-linux-x64.tar.xz"
  echo "$NODE_SHA256  $tmp/node.tar.xz" | sha256sum --check --quiet
  install -d -m 755 /opt/badminton/node.new
  tar -xJf "$tmp/node.tar.xz" -C /opt/badminton/node.new --strip-components=1 --no-same-owner
  rm -rf /opt/badminton/node
  mv /opt/badminton/node.new /opt/badminton/node
fi
/opt/badminton/node/bin/node --version

echo "== The badminton user (no login) and its data folder"
id badminton >/dev/null 2>&1 ||
  useradd --system --home-dir /var/lib/badminton --no-create-home --shell /usr/sbin/nologin badminton
install -d -m 750 -o badminton -g badminton /var/lib/badminton # database and backups

echo "== Secret that signs logins, kept across restarts"
install -d -m 700 /etc/badminton
if [ ! -f /etc/badminton/app.env ]; then
  secret="$(/opt/badminton/node/bin/node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))")"
  (umask 077 && echo "AUTH_SECRET=$secret" >/etc/badminton/app.env)
fi

echo "== Done. Memory now:"
free -m

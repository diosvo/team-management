#!/usr/bin/env bash
# Push the host configs in deploy/ and the root .env.vps to the VPS.
# Usage: bash deploy/sync.sh [ssh-host]   (default: portal-prod from ~/.ssh/config)
# .env.vps is gitignored: the one source of truth, kept on the Mac.
# Next.js would load a file named .env.production into local builds.
set -euo pipefail

HOST="${1:-portal-prod}"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$DIR/../.env.vps"
[[ -f "$ENV_FILE" ]] || { echo "Missing .env.vps in the repo root" >&2; exit 1; }

scp -q "$DIR/Caddyfile" "$HOST:/etc/caddy/Caddyfile.new"
scp -q "$DIR/team-portal.service" "$HOST:/etc/systemd/system/team-portal.service"
scp -q "$DIR/release.sh" "$DIR/cron.sh" "$DIR/scripts/traffic-report.sh" "$HOST:team-portal/"
scp -qr "$DIR/fail2ban" "$HOST:team-portal/"
scp -q "$DIR/crontab" "$HOST:/etc/cron.d/team-portal"
scp -q "$ENV_FILE" "$HOST:team-portal/shared/.env.new"

# Only swap in the Caddyfile once it validates, so a typo can't take the site down.
# Validate as the caddy user: validating opens the log file, and as root it would
# create /var/log/caddy/access.log owned by root, which the service can't write.
# In bash whatever the login shell is (zsh splits words differently). The braces
# make bash read it all first, so no command below can swallow the script.
ssh "$HOST" 'bash -s' << 'REMOTE'
{
  set -e
  mkdir -p /var/log/caddy && chown -R caddy:caddy /var/log/caddy
  runuser -u caddy -- caddy validate --config /etc/caddy/Caddyfile.new --adapter caddyfile
  mv /etc/caddy/Caddyfile.new /etc/caddy/Caddyfile
  systemctl reload caddy
  chmod +x ~/team-portal/release.sh ~/team-portal/cron.sh ~/team-portal/traffic-report.sh
  # cron.d files must be root-owned, not group/world-writable, and have no dot in the name.
  chown root:root /etc/cron.d/team-portal && chmod 644 /etc/cron.d/team-portal
  systemctl daemon-reload
  # Start on boot: creates the symlink once, then does nothing.
  systemctl enable -q team-portal
  # Restart only when the env changed (Node reads --env-file at start).
  cd ~/team-portal/shared && chmod 600 .env.new
  if cmp -s .env.new .env; then rm .env.new; echo "Env unchanged"
  else cp -p .env ".env.bak-$(date +%Y%m%d-%H%M%S)" 2>/dev/null || true
    mv .env.new .env && systemctl restart team-portal && echo "Env updated, app restarted"; fi
  # fail2ban service: installed once (aaPanel only manages it).
  if ! command -v fail2ban-client > /dev/null; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    apt-get install -y -qq -o Dpkg::Options::=--force-confold fail2ban python3-systemd iptables
  fi
  # Its config: copied only when changed, and put back if fail2ban rejects it.
  cd ~/team-portal/fail2ban
  files="filter.d/team-portal-probe.conf jail.d/team-portal.local"
  changed=
  for f in $files; do cmp -s "$f" "/etc/fail2ban/$f" || changed=1; done
  if [ -n "$changed" ]; then
    old=$(mktemp -d)
    for f in $files; do
      mkdir -p "$old/${f%/*}" "/etc/fail2ban/${f%/*}"
      if [ -e "/etc/fail2ban/$f" ]; then cp -p "/etc/fail2ban/$f" "$old/$f"; fi
      install -m 644 "$f" "/etc/fail2ban/$f"
    done
    if ! fail2ban-client -t; then
      for f in $files; do
        if [ -e "$old/$f" ]; then cp -p "$old/$f" "/etc/fail2ban/$f"; else rm -f "/etc/fail2ban/$f"; fi
      done
      echo "fail2ban config rejected, previous one restored" >&2
      exit 1
    fi
    rm -rf "$old"
  fi
  systemctl enable -q fail2ban
  if ! fail2ban-client ping > /dev/null 2>&1; then systemctl restart fail2ban
  elif [ -n "$changed" ]; then fail2ban-client reload > /dev/null; fi
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if fail2ban-client status team-portal-probe > /dev/null 2>&1; then up=1; break; fi
    sleep 1
  done
  if [ -z "${up:-}" ]; then
    echo "fail2ban is not running its team-portal-probe jail: journalctl -u fail2ban -n 30" >&2
    exit 1
  fi
  echo "fail2ban running"
  echo "Synced to $(hostname)"
} < /dev/null
REMOTE

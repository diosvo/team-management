#!/usr/bin/env bash
# Traffic report from Caddy's access log (GoAccess), and a server resource check.
# Runs on the VPS; deploy/sync.sh copies it to ~/team-portal/traffic-report.sh.
#
# Usage:
# • traffic-report.sh [30m|1h|7d|30d] [html|tui|live]   # default: 7d html
# • traffic-report.sh resources                         # CPU, RAM, disk, app, database
#
# From the Mac:
# • ssh -t portal-prod 'bash ~/team-portal/traffic-report.sh 1h live'
# • ssh portal-prod 'bash ~/team-portal/traffic-report.sh resources'
# • ssh portal-prod 'bash ~/team-portal/traffic-report.sh' \
#     && scp portal-prod:traffic-report.html . && open traffic-report.html
#
# Attack signals:
# • Requested Files: /.env and /wp-login.php probes. They rarely show as 404s,
#   since unknown signed-out paths redirect to /login.
# • Visitor Hostnames / IPs: busiest addresses.
#
# The report holds visitor IPs: never serve it publicly.
set -euo pipefail

resources() {
  echo "== Load ($(nproc) CPUs)"
  uptime
  echo
  echo "== Memory"
  free -h
  echo
  echo "== Disk"
  df -h /
  du -sh "$HOME"/team-portal/{releases,shared/uploads,backups} /var/log/caddy 2> /dev/null || true
  echo
  # The whole service, including the Chromium it starts for PDFs.
  echo "== App (team-portal)"
  systemctl show team-portal -p ActiveState -p ActiveEnterTimestamp -p NRestarts || true
  local mem
  mem="$(systemctl show team-portal -p MemoryCurrent --value || true)"
  if [[ "$mem" =~ ^[0-9]+$ ]]; then echo "Memory=$(numfmt --to=iec "$mem")"; fi
  echo
  echo "== Database (db container)"
  docker stats --no-stream --format 'CPU {{.CPUPerc}}  Memory {{.MemUsage}}' db || true
  echo
  echo "== Top processes by memory"
  ps -eo pid,pcpu,pmem,rss,comm --sort=-rss | sed -n '1,6p'
}

if [[ "${1:-}" == resources ]]; then
  resources
  exit 0
fi

SINCE="${1:-7d}"
MODE="${2:-html}"
LOG_DIR="${CADDY_LOG_DIR:-/var/log/caddy}"
REPORT="$HOME/traffic-report.html"

if ! [[ "$SINCE" =~ ^([0-9]+)([mhd])$ ]]; then
  echo "Unknown window: $SINCE (use 30m, 1h, 7d, ...)" >&2
  exit 2
fi
case "${BASH_REMATCH[2]}" in
  m) UNIT=60 ;;
  h) UNIT=3600 ;;
  d) UNIT=86400 ;;
esac
CUTOFF=$(($(date +%s) - 10#${BASH_REMATCH[1]} * UNIT))

case "$MODE" in
  html | tui | live) ;;
  *)
    echo "Unknown mode: $MODE (use html, tui or live)" >&2
    exit 2
    ;;
esac

if ! command -v goaccess > /dev/null; then
  echo "GoAccess is missing: apt install -y goaccess" >&2
  exit 1
fi
if ! [[ -r "$LOG_DIR/access.log" ]]; then
  echo "Can't read $LOG_DIR/access.log: is Caddy running, and are you root?" >&2
  exit 1
fi

# Requests since the cutoff: rotated logs (access-<time>.log.gz) first, then the current one.
requests() {
  local file
  for file in "$LOG_DIR"/access-*.log* "$LOG_DIR/access.log"; do
    [[ -e "$file" ]] || continue
    case "$file" in
      *.gz) gzip -cd "$file" ;;
      *) cat "$file" ;;
    esac
  done | awk -v cutoff="$CUTOFF" '
    /"http\.log\.access/ && match($0, /"ts":[0-9.]+/) &&
      substr($0, RSTART + 5, RLENGTH - 5) + 0 >= cutoff'
}

# Query strings are dropped: they can carry sign-in and reset tokens.
GOACCESS=(goaccess - --log-format=CADDY --no-query-string)

case "$MODE" in
  html)
    # GoAccess rejects empty input.
    if [[ "$(requests | wc -l)" -eq 0 ]]; then
      echo "No requests in the last $SINCE" >&2
      exit 1
    fi
    requests | "${GOACCESS[@]}" --no-progress \
      --html-report-title="Team portal traffic (last $SINCE)" -o "$REPORT"
    chmod 600 "$REPORT"
    echo "Report: $REPORT"
    ;;
  tui) requests | "${GOACCESS[@]}" ;;
  live)
    # `exec` makes $! the tail itself, so quitting GoAccess (q) also stops it.
    exec 3< <(
      requests
      exec tail -n 0 -F "$LOG_DIR/access.log" 2> /dev/null
    )
    trap 'kill "$!" 2> /dev/null || true' EXIT
    "${GOACCESS[@]}" <&3
    ;;
esac

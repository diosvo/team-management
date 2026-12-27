#!/usr/bin/env bash
# Live traffic reports (GoAccess) on this Mac, streamed from the VPS over SSH.
#
# Usage: bash traffic/traffic-live.sh [start|stop] [all|portal|intro] [30m|1h|7d|30d]
# - start: runs in the background; the terminal can be closed.
# - stop:  stops every live report and deletes its files.
# - Neither: runs in this terminal until Ctrl+C.
# - Default: all 7d.
#
# - portal: http://localhost:7890 (updates on 7891)
# - intro:  http://localhost:7892 (updates on 7893)
# - security: http://localhost:7894, suspicious IPs of both sites (only with `all`)
#
# - Reads as the SSH host `portal-readonly`; HOST=<ssh-host> picks another.
# - Copied ban commands use `portal-prod`, which may change bans; BAN_HOST=<ssh-host> picks another.
# - Listens on 127.0.0.1 only: the reports hold visitor IPs.
# - traffic-guide.js and .css adjust the page: notes, columns, pagination.
# - Countries come from the free DB-IP database, downloaded once a month; IPs are looked up locally.
# - The security page also reads the current fail2ban bans; it never changes them.
# - Drops query strings on the VPS (they can carry tokens) and UptimeRobot checks.
set -euo pipefail

# PIDs of the running traffic-live.sh scripts, without this one and its subshells.
running() {
  local pid
  for pid in $(pgrep -u "$UID" -f '^([^ ]*/)?bash ([^ ]*/)?traffic-live\.sh' || true); do
    [[ "$pid" == "$$" ]] && continue
    [[ "$(ps -o ppid= -p "$pid" | tr -d ' ')" == "$$" ]] && continue
    echo "$pid"
  done
}

stop() {
  local pids
  pids="$(running)"
  if [[ -z "$pids" ]]; then
    echo "No live report is running."
    return
  fi
  # shellcheck disable=SC2086
  kill $pids 2> /dev/null || true
  for _ in {1..15}; do
    if [[ -z "$(running)" ]]; then
      echo "Live reports stopped."
      return
    fi
    sleep 1
  done
  echo "Still running: $(running | xargs)" >&2
  exit 1
}

ACTION=run
case "${1:-}" in
  start | stop)
    ACTION="$1"
    shift
    ;;
esac
if [[ "$ACTION" == stop ]]; then
  if (($#)); then
    echo "stop takes no options: it stops every live report" >&2
    exit 2
  fi
  stop
  exit 0
fi

SITES="${1:-all}"
SINCE="${2:-7d}"
HOST="${HOST:-portal-readonly}"
BAN_HOST="${BAN_HOST:-portal-prod}"

# Sets NAME, PORT, LOG_DIR and DOMAIN of a site.
site_config() {
  case "$1" in
    portal) NAME=Portal PORT=7890 LOG_DIR=/var/log/caddy DOMAIN=saigon-rovers.com ;;
    intro) NAME=Intro PORT=7892 LOG_DIR=/var/log/caddy/intro DOMAIN=intro.saigon-rovers.com ;;
  esac
}

case "$SITES" in
  all) SITES="portal intro" ;;
  portal | intro) ;;
  *)
    echo "Unknown site: $SITES (use all, portal or intro)" >&2
    exit 2
    ;;
esac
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

for tool in goaccess python3; do
  if ! command -v "$tool" > /dev/null; then
    echo "$tool is missing: brew install $tool" >&2
    exit 1
  fi
done

# Starts this script again in the background and waits until its pages are ready.
if [[ "$ACTION" == start ]]; then
  log="${TMPDIR:-/tmp}/traffic-live-${SITES// /-}.log"
  nohup bash "${BASH_SOURCE[0]}" "${1:-all}" "$SINCE" > "$log" 2>&1 < /dev/null &
  pid=$!
  until grep -q '^Live\.' "$log"; do
    if ! kill -0 "$pid" 2> /dev/null; then
      cat "$log" >&2
      exit 1
    fi
    sleep 1
  done
  grep http "$log"
  echo "Running in the background. Stop: bash ${BASH_SOURCE[0]} stop"
  exit 0
fi

# Prints the path of the country database; nothing if there is none.
# - Downloads this month's file once.
# - Falls back to an older file when the download fails.
geo_db() {
  local dir="${XDG_CACHE_HOME:-$HOME/.cache}/traffic-live" month file old
  month="$(date +%Y-%m)"
  file="$dir/country-$month.mmdb"
  mkdir -p "$dir"
  if ! [[ -s "$file" ]]; then
    if curl -fsSL --max-time 60 "https://download.db-ip.com/free/dbip-country-lite-$month.mmdb.gz" \
      | gzip -dc > "$file.part" 2> /dev/null; then
      mv "$file.part" "$file"
      for old in "$dir"/country-*.mmdb; do
        [[ "$old" == "$file" ]] || rm -f "$old"
      done
    else
      rm -f "$file.part"
      echo "Couldn't download this month's country database." >&2
      file=""
      for old in "$dir"/country-*.mmdb; do
        if [[ -s "$old" ]]; then file="$old"; fi
      done
    fi
  fi
  echo "$file"
}

GEO=()
GEO_DB="$(geo_db)"
if [[ -n "$GEO_DB" ]]; then GEO=(--geoip-database="$GEO_DB"); fi

# Runs on the VPS: past requests since the cutoff, then new ones as they arrive.
# --pid ends tail with the SSH session.
# UptimeRobot: only its own checks of / and /login are dropped; anyone can use its name.
REMOTE='
set -euo pipefail
dir="$1" cutoff="$2" log="$1/access.log"
size="$(stat -c %s "$log")"
clean() {
  sed -uE "/\"http\.log\.access/!d
    /\"method\":\"(GET|HEAD)\",\"host\":\"[^\"]*\",\"uri\":\"\/(login)?\",\"headers\":\{.*\"User-Agent\":\[\"Mozilla\/5\.0\+\(compatible; UptimeRobot\/2\.0; http:\/\/www\.uptimerobot\.com\/\)\"\]/d
    s/(\"uri\":\"[^\"?]*)\?[^\"]*/\1/; s/(\"(Referer|Location)\":\[\"[^\"?]*)\?[^\"]*/\1/g"
}
{
  for file in "$dir"/access-*.log*; do
    [[ -e "$file" ]] || continue
    case "$file" in *.gz) gzip -cd "$file" ;; *) cat "$file" ;; esac
  done
  head -c "$size" "$log"
} | awk -v cutoff="$cutoff" '\''
  match($0, /"ts":[0-9.]+/) && substr($0, RSTART + 5, RLENGTH - 5) + 0 >= cutoff'\'' | clean
echo "history sent" >&2
tail --pid="$PPID" -c "+$((size + 1))" -F "$log" 2> /dev/null | clean
'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d)"
PIDS=()
cleanup() {
  trap - EXIT INT TERM
  if ((${#PIDS[@]})); then kill "${PIDS[@]}" 2> /dev/null || true; fi
  wait 2> /dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT
trap 'exit 0' INT TERM

need_port() {
  if lsof -nP -iTCP:"$1" -sTCP:LISTEN > /dev/null 2>&1; then
    echo "Port $1 is in use: is another live report running?" >&2
    exit 1
  fi
}

# Streams a site's requests from the VPS into a file.
fetch() {
  local site="$1" page="$WORK/$1"
  site_config "$site"
  need_port "$PORT"
  need_port $((PORT + 1))
  mkdir "$page"
  cp "$SCRIPT_DIR"/traffic-guide.{js,css} "$page/"

  ssh -o ServerAliveInterval=30 "$HOST" "bash -s -- $LOG_DIR $CUTOFF" \
    <<< "$REMOTE" > "$WORK/$site.requests" 2> "$WORK/$site.ssh.log" &
  PIDS+=("$!")
}

# Starts GoAccess and the page once past requests are here, so the first view is complete.
serve() {
  local site="$1" page="$WORK/$1" ws
  site_config "$site"
  ws=$((PORT + 1))
  until grep -q '^history sent' "$WORK/$site.ssh.log" 2> /dev/null; do
    check
    sleep 0.5
  done
  sleep 1

  # Reads a file: GoAccess drops lines from a live pipe.
  # --origin: other websites open in the browser can't read the live data.
  goaccess "$WORK/$site.requests" --log-format=CADDY --no-query-string --tz=Asia/Ho_Chi_Minh \
    --real-time-html --addr=127.0.0.1 --port="$ws" \
    --ws-url="ws://localhost:$ws" --origin="http://localhost:$PORT" \
    --ignore-panel=ASN ${GEO[@]+"${GEO[@]}"} \
    --html-custom-js=traffic-guide.js --html-custom-css=traffic-guide.css \
    --html-report-title="$DOMAIN (live, last $SINCE)" -o "$page/index.html" \
    < /dev/null > "$WORK/$site.log" 2>&1 &
  PIDS+=("$!")
  python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$page" > /dev/null 2>&1 &
  PIDS+=("$!")
}

# Suspicious IPs of both sites, from the same request files.
SECURITY_PORT=7894
serve_security() {
  need_port "$SECURITY_PORT"
  # The portal's own components, bundled into one file.
  if ! "$SCRIPT_DIR/../node_modules/.bin/esbuild" "$SCRIPT_DIR/security/page/main.tsx" \
    --bundle --minify --jsx=automatic --define:process.env.NODE_ENV='"production"' --define:process.env={} \
    --log-level=error --outfile="$WORK/page.js"; then
    echo "Couldn't build the security page: run pnpm install first." >&2
    exit 1
  fi
  python3 "$SCRIPT_DIR/security/server.py" "$SECURITY_PORT" "$WORK" "$SINCE" "$HOST" "$BAN_HOST" \
    ${GEO_DB:+--geo "$GEO_DB"} < /dev/null > "$WORK/security.log" 2>&1 &
  PIDS+=("$!")
}

# Exits when any process has stopped (SSH dropped, GoAccess failed).
check() {
  local pid
  for pid in "${PIDS[@]}"; do
    kill -0 "$pid" 2> /dev/null && continue
    echo "A live report stopped (connection lost?). Run the script again." >&2
    tail -n 5 "$WORK"/*.log >&2
    exit 1
  done
}

for site in $SITES; do fetch "$site"; done
for site in $SITES; do serve "$site"; done
for site in $SITES; do
  until [[ -s "$WORK/$site/index.html" ]]; do
    check
    sleep 1
  done
  site_config "$site"
  echo "$NAME: http://localhost:$PORT"
done
if [[ "$SITES" == "portal intro" ]]; then
  serve_security
  until curl -fs -o /dev/null "http://localhost:$SECURITY_PORT/"; do
    check
    sleep 0.5
  done
  echo "Security: http://localhost:$SECURITY_PORT"
fi
echo "Live. Ctrl+C to stop."

while true; do
  check
  sleep 1
done

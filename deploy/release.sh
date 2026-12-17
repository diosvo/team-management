#!/usr/bin/env bash
# Runs on the VPS: unpack ~/team-portal/app.tar.gz (scripts/bundle.sh) and switch to it.
# • Migrate as the owner, re-grant the app role, flip `current`, restart.
# • Rollback: ln -sfn ~/team-portal/releases/<previous> ~/team-portal/current
#   && systemctl restart team-portal (migrations are not undone).
set -euo pipefail

BASE="$HOME/team-portal"
cd "$BASE"
set -a; . "$BASE/shared/.env"; set +a

REL="$BASE/releases/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$REL"
tar -xzf app.tar.gz -C "$REL"
rm app.tar.gz

# migrate.cjs resolves src/drizzle/migrations from the working directory.
(cd "$REL" && DATABASE_URL="$ADMIN_DATABASE_URL" node migrate.cjs)
docker exec -i db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q \
  -v app_user="$APP_DB_USER" -v app_password="$APP_DB_PASSWORD" < "$REL/app-role.sql"

ln -sfn "$REL" current
systemctl restart team-portal

for _ in $(seq 30); do
  if curl -fs -o /dev/null http://127.0.0.1:3000/login; then
    echo "App is up: $REL"
    # Keep the last 3 releases.
    ls -1dt releases/* | tail -n +4 | xargs -r rm -rf
    exit 0
  fi
  sleep 2
done

echo "App did not become healthy" >&2
journalctl -u team-portal -n 40 --no-pager >&2
exit 1

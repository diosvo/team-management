#!/usr/bin/env bash
# Cron jobs (deploy/crontab).
# • call <path>: hit a cron route through the public domain, so report links and
#   the Puppeteer session use the real origin (requestOrigin reads the Host header).
# • backup: compressed pg_dump into ~/team-portal/backups, keeping BACKUP_KEEP_DAYS days.
set -euo pipefail
set -a; . /root/team-portal/shared/.env; set +a

case "${1:-}" in
  call)
    curl -fsS -m 120 -H "Authorization: Bearer $CRON_SECRET" "$PRODUCTION_URL$2"
    echo
    ;;
  backup)
    dir=/root/team-portal/backups
    mkdir -p "$dir"
    file="$dir/db-$(date -u +%Y%m%d-%H%M).sql.gz"
    docker exec db pg_dump --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "$file.tmp"
    mv "$file.tmp" "$file"
    find "$dir" -name 'db-*.sql.gz' -mtime "+${BACKUP_KEEP_DAYS:-14}" -delete
    echo "Backup written: $file"
    ;;
  *)
    echo "Usage: cron.sh call <path> | backup" >&2
    exit 2
    ;;
esac

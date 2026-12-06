#!/bin/sh
# Daily database dump plus a copy of uploaded images. Keeps the newest $KEEP_DAYS days.
set -eu
KEEP_DAYS="${KEEP_DAYS:-14}"
INTERVAL="${BACKUP_INTERVAL_SECONDS:-86400}"
mkdir -p /backups
while true; do
  stamp="$(date +%Y%m%d-%H%M%S)"
  if pg_dump -h db -U "$POSTGRES_USER" -d "$POSTGRES_DB" | gzip > "/backups/db-$stamp.sql.gz.tmp"; then
    mv "/backups/db-$stamp.sql.gz.tmp" "/backups/db-$stamp.sql.gz"
    tar -czf "/backups/uploads-$stamp.tar.gz" -C /data/uploads . 2>/dev/null || true
    echo "backup $stamp ok"
  else
    echo "backup $stamp FAILED" >&2
  fi
  find /backups -type f -mtime +"$KEEP_DAYS" -name '*.gz' -delete
  sleep "$INTERVAL"
done

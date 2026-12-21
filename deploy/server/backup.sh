#!/bin/sh
# Backs up SkillsTree's database and uploaded receipts into ./backups.
# Run by an administrator; it only talks to the containers of the compose file beside it.
set -eu
cd "$(dirname "$0")"
umask 077

DIR=${BACKUP_DIR:-./backups}
KEEP_DAYS=${KEEP_DAYS:-14}
STAMP=$(date -u +%Y%m%d-%H%M%S)
mkdir -p "$DIR"
trap 'rm -f "$DIR/.partial-$STAMP".*' EXIT

compose() { docker compose "$@" </dev/null; }

compose exec -T postgres pg_dump -U skilltree -d skilltree --clean --if-exists >"$DIR/.partial-$STAMP.sql"
# A dump cut short must never replace a good backup.
grep -q "PostgreSQL database dump complete" "$DIR/.partial-$STAMP.sql"
gzip -c "$DIR/.partial-$STAMP.sql" >"$DIR/.partial-$STAMP.gz"
mv "$DIR/.partial-$STAMP.gz" "$DIR/db-$STAMP.sql.gz"

compose exec -T api tar -C /app -czf - uploads >"$DIR/.partial-$STAMP.tgz"
gzip -t "$DIR/.partial-$STAMP.tgz"
mv "$DIR/.partial-$STAMP.tgz" "$DIR/uploads-$STAMP.tar.gz"

# Old copies are removed only after today's backup has succeeded.
find "$DIR" -maxdepth 1 \( -name 'db-*.sql.gz' -o -name 'uploads-*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete

echo "$(date -u +%FT%TZ) backup ok: db-$STAMP.sql.gz $(du -h "$DIR/db-$STAMP.sql.gz" | cut -f1), uploads-$STAMP.tar.gz $(du -h "$DIR/uploads-$STAMP.tar.gz" | cut -f1)"

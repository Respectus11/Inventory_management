#!/bin/sh
set -e

BACKUP_DIR="/backups"
mkdir -p "$BACKUP_DIR"

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
FILE="$BACKUP_DIR/retail_inventory_${TIMESTAMP}.sql.gz"

echo "[db_backup] Starting pg_dump at $TIMESTAMP..."
pg_dump -h "${PGHOST:-postgres_db}" -U "${PGUSER:-retail_admin}" -d "${PGDATABASE:-retail_inventory}" | gzip > "$FILE"
echo "[db_backup] Saved $FILE"

# Retain last 14 daily backups
find "$BACKUP_DIR" -name "retail_inventory_*.sql.gz" -type f -mtime +14 -delete

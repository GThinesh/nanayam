#!/usr/bin/env bash
set -euo pipefail

set -a
source /etc/nanayam/mongo.env
set +a

BACKUP_DIR=/opt/nanayam/backups
STAMP=$(date +%Y%m%d-%H%M%S)
mkdir -p "$BACKUP_DIR"

podman exec nanayam-mongo mongodump \
  --username "$MONGO_INITDB_ROOT_USERNAME" \
  --password "$MONGO_INITDB_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  --db nanayam \
  --archive --gzip > "$BACKUP_DIR/nanayam-$STAMP.archive.gz"

find "$BACKUP_DIR" -name 'nanayam-*.archive.gz' -mtime +30 -delete

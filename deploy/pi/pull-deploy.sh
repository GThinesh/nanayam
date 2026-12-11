#!/usr/bin/env bash
# Pull the latest Nanayam image and restart the stack only when it changed.
# Intended for cron on the Pi. The compose files live next to this script.
set -euo pipefail

cd "$(dirname "$0")"
exec 9>/tmp/nanayam-deploy.lock
flock -n 9 || exit 0

docker compose -f compose.registry.yaml pull --quiet app
docker compose -f compose.registry.yaml up -d --remove-orphans

for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:8098/api/health >/dev/null 2>&1; then
        exit 0
    fi
    sleep 2
done

echo "Nanayam health check failed after 60 seconds" >&2
exit 1

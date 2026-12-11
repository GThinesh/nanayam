# Raspberry Pi deployment

Current deployment: Docker Compose on the Pi, artifacts built on the PC. No Java, nginx, or Maven is installed on the host; everything runs in containers. Only port 80 is published.

Target: Raspberry Pi 5, 4 GB RAM, Debian 13, Docker with the Compose plugin.

## What runs

| Container | Image | Exposure | Notes |
|---|---|---|---|
| `nanayam-mongo` | `mongo:8` | internal only | 256 MB WiredTiger cache |
| `nanayam-backend` | `eclipse-temurin:17-jre` + prebuilt jar | internal only | `-Xmx256m`, 128 MB metaspace |
| `nanayam-frontend` | `nginx:1.27-alpine` + prebuilt `dist` | host port 80 | proxies `/api` to `backend:8080` |

Measured on the Pi: java about 259 MB RSS, mongod about 192 MB, nginx about 16 MB.

The Compose kernel on this Pi does not enforce container memory limits (`mem_limit` is discarded), so the real caps are the JVM flags and the Mongo cache setting.

## Build on the PC

```powershell
mvn -f backend/pom.xml -DskipTests package
npm --prefix frontend run build
```

Stage these six items in one directory:

- `backend/target/nanayam-backend-0.1.0.jar` as `app.jar`
- `frontend/dist/` as `dist/`
- `deploy/pi/docker/backend.Dockerfile`
- `deploy/pi/docker/frontend.Dockerfile`
- `deploy/pi/docker/nginx.conf`
- `deploy/pi/docker/compose.yaml`

## Deploy or update

Copy the staged directory to `/home/thinesh/nanayam` on the Pi, then:

```bash
cd /home/thinesh/nanayam
docker compose up -d --build
docker compose ps
curl -sS http://127.0.0.1/api/health
```

Open `http://<pi-ip>/` on the LAN. The app password is the one stored in the `app_settings` document; change it in Settings after the first login.

## Data

The stack uses the existing Docker volume through an external name:

```yaml
volumes:
  mongo-data:
    external: true
    name: myvault-test-mongo-data
```

That volume holds both the old `myvault` database (kept as a backup) and the active `nanayam` database. Do not remove it unless you intend to lose the data.

Backup:

```bash
docker exec nanayam-mongo mongodump --db nanayam --archive --gzip > ~/nanayam-$(date +%F).archive.gz
```

Restore:

```bash
gunzip -c ~/nanayam-YYYY-MM-DD.archive.gz | docker exec -i nanayam-mongo mongorestore --archive --gzip --drop
```

Copy backups off the Pi. A backup that only exists on the Pi is not a backup.

## Cloudflare

The frontend listens on port 80 for a Cloudflare Tunnel to target. Point `cloudflared` at `http://127.0.0.1:80`, or at the Pi's LAN address from another machine on the network.

When the public URL is HTTPS, set `COOKIE_SECURE: "true"` in the backend environment and recreate it:

```bash
docker compose up -d backend
```

With `COOKIE_SECURE=true`, plain HTTP LAN access will not receive the session cookie. Keep it false if LAN HTTP access matters, or access through the tunnel only.

To keep port 80 off the LAN when only the tunnel should reach it, change the frontend port mapping to `"127.0.0.1:80:80"`.

## Logs and troubleshooting

```bash
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f mongo
docker compose restart backend
free -h
df -h /
```

If the backend starts before Mongo is ready, Compose waits on the Mongo healthcheck. If that is bypassed, the container restarts until the connection works; scheduled jobs catch up on startup.

## Legacy host deployment

`nanayam-backend.service`, `nanayam-mongo.service`, the env examples, and `nginx-nanayam.conf` describe the earlier systemd plus Podman layout. They are kept for reference and are not used by the current deployment.

## Hardware notes

- Boot from NVMe or a USB 3 SSD. SD cards wear out under database writes.
- Use the official 27 W USB-C supply and the active cooler.
- Keep the Pi on a small UPS if possible. Jobs catch up after a clean boot, but sudden power loss is hard on any database.

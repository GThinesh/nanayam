# Raspberry Pi deployment

Current deployment: one Spring Boot container serves the API and the built SPA, with MongoDB beside it. nginx is gone because the SPA is embedded in the jar. Only port 8098 is published.

Target: Raspberry Pi 5, 4 GB RAM, Debian 13, Docker with the Compose plugin.

## What runs

| Container | Image | Exposure | Notes |
|---|---|---|---|
| `nanayam-app` | `ghcr.io/gthinesh/nanayam` (Temurin 17 + jar with SPA) | host port 8098 | serves `/api` and the SPA; `-Xmx256m` |
| `nanayam-mongo` | `mongo:8` | internal only | 256 MB WiredTiger cache |

Measured on the Pi: java about 259 MB RSS, mongod about 192 MB.

The Compose kernel on this Pi does not enforce container memory limits (`mem_limit` is discarded), so the real caps are the JVM flags and the Mongo cache setting.

## Build and deploy

Everything builds in GitHub Actions on a push to `main`: install, test, and build the frontend, then Maven runs the backend tests and packages the jar with `frontend/dist` embedded. The workflow builds a `linux/arm64` image and pushes it to GitHub Container Registry:

- `ghcr.io/gthinesh/nanayam:latest`
- `ghcr.io/gthinesh/nanayam:<commit sha>`

The Pi does not build. An update happens only when you run the update script.

### Update on demand

From the repo root on the PC:

```powershell
./deploy/pi/update.ps1              # latest
./deploy/pi/update.ps1 -Tag 3f2a9c1 # pin a SHA or roll back
```

It SSHes to the Pi, pulls the image tag into `compose.registry.yaml`, recreates the app container, and checks health on 8098. When the tag is unchanged, Compose leaves the container alone.

The `nanayam` package is public, so the Pi needs no registry login. If you make it private, log in once on the Pi with a token that has `read:packages`:

```bash
echo "<token>" | docker login ghcr.io -u GThinesh --password-stdin
```

To pin a release or roll back, set `NANAYAM_TAG` to a commit SHA in a `.env` file next to `compose.registry.yaml`, or edit the image tag directly.

### Manual fallback

`redeploy.ps1` builds on the PC, ships the jar, and restarts the stack. It builds the frontend first because Maven embeds it:

```powershell
./deploy/pi/redeploy.ps1
./deploy/pi/redeploy.ps1 -RunTests
```

Open `http://<pi-ip>:8098/` on the LAN. The app password is the one stored in the `app_settings` document; change it in Settings after the first login.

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

The Pi already runs an existing `cloudflared` systemd service with a dashboard-managed token tunnel (`/etc/cloudflared/token`). Do not install a second tunnel; add the app to that one.

In Cloudflare Zero Trust, go to Networks, Tunnels, open the existing tunnel, and add a Public Hostname:

- Subdomain and domain: for example `nanayam.example.com`
- Service type: `HTTP`
- URL: `localhost:8098`

`cloudflared` runs on the Pi host, so `localhost:8098` reaches the published nginx port. Cloudflare creates the DNS record and terminates TLS.

Once the hostname answers over HTTPS, set `COOKIE_SECURE: "true"` in `compose.yaml` and recreate the backend:

```bash
cd /home/thinesh/nanayam
docker compose up -d backend
```

With `COOKIE_SECURE=true`, plain HTTP LAN access no longer receives the session cookie. Use the Cloudflare hostname, or keep the value false if LAN HTTP access matters more.

If the tunnel should be the only way in, change the frontend port mapping to `"127.0.0.1:8098:80"` and redeploy.

## Access log

Every HTTP request to the app is written to `~/nanayam/logs/access.YYYY-MM-DD.log` on the Pi, mounted into the container at `/var/log/nanayam`. Each line holds remote address, `CF-Connecting-IP`, `X-Forwarded-For`, timestamp, request line, status, bytes sent, and duration in milliseconds.

```bash
tail -f ~/nanayam/logs/access.$(date +%F).log
```

From the repo root on the PC, the `logs.ps1` helper does the same over SSH:

```powershell
./deploy/pi/logs.ps1 -Follow          # stream requests
./deploy/pi/logs.ps1 -Date 2026-12-10 # a past day
./deploy/pi/logs.ps1 -List            # which files exist
```

Behind the Cloudflare tunnel the remote address is `127.0.0.1`; the real client is the `CF-Connecting-IP` or `X-Forwarded-For` field. Files rotate daily and are deleted after 30 days (`ACCESS_LOG_MAX_DAYS`). Set `ACCESS_LOG_ENABLED: "false"` in the app environment to turn logging off, and `ACCESS_LOG_DIR` to write somewhere else.

## Logs and troubleshooting

```bash
docker compose -f compose.registry.yaml logs -f app
docker compose -f compose.registry.yaml logs -f mongo
docker compose -f compose.registry.yaml restart app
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

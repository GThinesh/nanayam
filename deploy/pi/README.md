# Raspberry Pi 5 deployment

Target: Raspberry Pi 5, 4 GB RAM, 30 GB free, 64-bit Raspberry Pi OS on NVMe or a USB 3 SSD.

## Verdict

Keep MongoDB and Spring Boot. The stack fits with room to spare, so a lightweight database rewrite is not justified. The Pi only runs the app. The jar and the SPA are built on the PC and copied over.

| Process | Expected RAM |
|---|---|
| OS and base services | 400 to 600 MB |
| MongoDB, 256 MB WiredTiger cache, 768 MB container limit | 450 to 650 MB |
| JVM, 256 MB heap | 350 to 450 MB |
| nginx | about 10 MB |
| Total | 1.3 to 1.7 GB |

Disk: OS 4 to 6 GB, MongoDB image about 1 GB, headless JRE about 150 MB, jar 34 MB, SPA about 1 MB, data under 100 MB for years. That is roughly 8 to 10 GB used out of 30 GB.

## What runs where

- MongoDB in a rootful Podman container, bound to `127.0.0.1:27017`, memory limited to 768 MB, WiredTiger cache at 256 MB.
- Backend under systemd with a headless Java 17 runtime and a 256 MB heap.
- SPA served by nginx from `/opt/nanayam/frontend`, with `/api` proxied to `127.0.0.1:8080`.

## 1. Prepare the Pi

Use a 64-bit image. Check with `uname -m`, which must print `aarch64`.

```bash
sudo apt update
sudo apt full-upgrade -y
sudo apt install -y openjdk-17-jre-headless nginx podman ufw
id nanayam >/dev/null 2>&1 || sudo useradd --system --home-dir /opt/nanayam --shell /usr/sbin/nologin nanayam
sudo mkdir -p /opt/nanayam/backend /opt/nanayam/frontend /opt/nanayam/backups /opt/nanayam/deploy /etc/nanayam
sudo chown -R nanayam:nanayam /opt/nanayam
sudo podman pull mongo:8
```

If your image ships Java 21 instead of 17, the Java 17 bytecode still runs on it.

## 2. Build on the PC

Run these from `E:\MyValut`.

```powershell
mvn -f backend/pom.xml -DskipTests package
npm --prefix frontend run build
```

## 3. Copy the artifacts and deploy files

```powershell
scp backend/target/nanayam-backend-0.1.0.jar pi@raspberrypi:/tmp/nanayam-backend.jar
scp -r frontend/dist/* pi@raspberrypi:/tmp/nanayam-frontend/
scp -r deploy/pi pi@raspberrypi:/tmp/nanayam-pi
```

On the Pi:

```bash
sudo install -o nanayam -g nanayam -m 644 /tmp/nanayam-backend.jar /opt/nanayam/backend/app.jar
sudo mkdir -p /opt/nanayam/frontend
sudo cp -r /tmp/nanayam-frontend/* /opt/nanayam/frontend/
sudo chmod -R a+rX /opt/nanayam/frontend
sudo chown -R nanayam:nanayam /opt/nanayam/frontend

sudo cp /tmp/nanayam-pi/nanayam-mongo.service /etc/systemd/system/
sudo cp /tmp/nanayam-pi/nanayam-backend.service /etc/systemd/system/
sudo cp /tmp/nanayam-pi/nginx-nanayam.conf /etc/nginx/sites-available/nanayam
sudo cp /tmp/nanayam-pi/backup.sh /opt/nanayam/deploy/backup.sh
sudo chmod 750 /opt/nanayam/deploy/backup.sh

sudo cp /tmp/nanayam-pi/mongo.env.example /etc/nanayam/mongo.env
sudo cp /tmp/nanayam-pi/backend.env.example /etc/nanayam/backend.env
sudo chmod 600 /etc/nanayam/mongo.env /etc/nanayam/backend.env
```

Edit both env files and replace `change-me` with a strong password. Use the same value in `mongo.env` and in the `MONGODB_URI` inside `backend.env`. If the password contains characters such as `@`, `:`, `/`, or `?`, percent-encode them in the URI.

## 4. Start the services

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now nanayam-mongo
sudo systemctl enable --now nanayam-backend
systemctl status nanayam-mongo nanayam-backend
curl http://127.0.0.1:8080/api/health
```

## 5. Start nginx

```bash
sudo ln -sf /etc/nginx/sites-available/nanayam /etc/nginx/sites-enabled/nanayam
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx
```

Open `http://raspberrypi.local/` from the LAN. Create the app password on first run:

```bash
curl -sS -X POST http://127.0.0.1/api/auth/setup \
  -H 'Content-Type: application/json' \
  -d '{"password":"choose-one"}'
```

Then sign in through the SPA.

## 6. HTTPS with Tailscale

For a personal finance app, avoid exposing port 80 to the internet. Tailscale gives you an HTTPS address reachable only from your devices.

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale serve --bg https / http://127.0.0.1:80
```

Set `COOKIE_SECURE=true` in `/etc/nanayam/backend.env`, then run `sudo systemctl restart nanayam-backend`. Open the HTTPS URL printed by `tailscale serve status`.

For LAN-only use, keep `COOKIE_SECURE=false` and restrict the firewall to your local subnet. Do not open port 27017.

## 7. Backups

The script dumps the `nanayam` database into `/opt/nanayam/backups` and keeps 30 days. Test it once.

```bash
sudo /opt/nanayam/deploy/backup.sh
ls -lh /opt/nanayam/backups
sudo crontab -e
```

Add this line:

```cron
15 3 * * * /opt/nanayam/deploy/backup.sh >> /var/log/nanayam-backup.log 2>&1
```

Copy the archives off the Pi with `rsync` or `scp`. A backup that exists only on the Pi is not a backup.

Restore:

```bash
source /etc/nanayam/mongo.env
podman exec -i nanayam-mongo mongorestore \
  --username "$MONGO_INITDB_ROOT_USERNAME" \
  --password "$MONGO_INITDB_ROOT_PASSWORD" \
  --authenticationDatabase admin \
  --archive --gzip --drop < /opt/nanayam/backups/nanayam-YYYYMMDD-HHMMSS.archive.gz
```

## 8. Updates

Rebuild on the PC, copy the jar and `dist`, then:

```bash
sudo systemctl restart nanayam-backend
sudo systemctl reload nginx
```

## Troubleshooting

- `journalctl -u nanayam-backend -n 100 --no-pager`
- `journalctl -u nanayam-mongo -n 100 --no-pager`
- `sudo podman logs nanayam-mongo`
- `free -h` and `df -h`
- `ss -lntp | grep -E '80|8080|27017'`

If the backend starts before Mongo is ready, it will restart until the connection works. The scheduled jobs catch up on startup.

## Why not SQLite or Nitrite

At 4 GB the current stack leaves roughly 2.4 GB of headroom. Rewriting the repository layer and the report aggregations for a lighter database would cost real work and lose MongoDB behavior for no capacity gain here. Revisit that only on a 1 GB or 2 GB device.

## Hardware notes

- Boot from NVMe or a USB 3 SSD. SD cards wear out under database writes.
- Use the official 27 W USB-C supply and the active cooler.
- Keep the Pi on a small UPS if possible. The jobs catch up after a clean boot, but sudden power loss is hard on any database.

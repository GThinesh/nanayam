# நாணயம் (Nanayam)

Personal finance for a single user holding assets in SEK, LKR, and USD. Spring Boot backend, React SPA, MongoDB.

## Status

The backend and SPA run against MongoDB, deployed on a Raspberry Pi and served through an existing Cloudflare tunnel. Production is a single Spring Boot unit: `frontend/dist` is embedded in the jar, Spring serves the SPA with client-route fallback, and one container provides both UI and API. 68 backend tests and 56 frontend tests pass. GitHub Actions builds, tests, and publishes a `linux/arm64` image to GHCR on every push to `main`; run `deploy/pi/update.ps1` to apply the published image on the Pi.

## Layout

- `backend/` Spring Boot 4.2 on Java 17, Maven; embeds `frontend/dist` at package time
- `frontend/` React 19 and Vite 8, TypeScript, Vitest
- `docs/data-model.html` ER diagram and data model
- `docs/design/` approved static design templates and four palettes
- `deploy/pi/` Pi Compose stack, redeploy script, pull script, and runbook
- `.github/workflows/build.yml` CI: test, package, build arm64 image, push to GHCR
- `docker-compose.yml` run the published image with MongoDB locally

## Run locally

Prerequisites: JDK 17, Maven 3.9, Node 24, and MongoDB 8. Use Docker Desktop if MongoDB is not installed.

1. Start MongoDB.

   docker run --rm -d --name nanayam-mongo -p 27017:27017 -v nanayam-mongo:/data/db mongo:8

2. Start the backend.

   $env:MONGODB_URI='mongodb://localhost:27017/nanayam'
   mvn -f backend/pom.xml spring-boot:run

   It listens on http://localhost:8080.

3. Start the frontend.

   npm --prefix frontend install
   npm --prefix frontend run dev

   Open http://localhost:5173. Vite proxies `/api` to port 8080.

On first run the SPA asks you to choose the vault password. The same setup can be done with curl.

   curl -X POST http://localhost:8080/api/auth/setup -H "Content-Type: application/json" -d '{"password":"choose-one"}'

After that, sign in through the SPA at http://localhost:5173.

## Currencies

Supported currencies, the default display currency, and the current view currency are stored in
`app_settings` (seeded with SEK, LKR, and USD). Add a currency in Settings; its Frankfurter
history loads immediately and the daily rate job then keeps it current. A currency linked to any
account cannot be removed, and the default display currency cannot be removed. Exchange rates are
stored as one document per date with a `rates` map (code to units per USD), migrated from the
legacy `sek`/`lkr` columns on startup.

## Dev stack with seeded data (Podman or Docker Compose)

`compose.dev.yml` builds the whole stack from source (Vite SPA + Spring Boot jar) and runs the
backend with the `dev` profile, which seeds a full demo vault into MongoDB on first start.

   podman compose -f compose.dev.yml up -d --build

Open http://localhost:8098 and sign in with password `nanayam-dev` (override with
`DEV_SEED_PASSWORD`). The seed is skipped once accounts exist; to reseed from scratch:

   podman compose -f compose.dev.yml down
   podman volume rm nanayam-dev_nanayam-dev-mongo
   podman compose -f compose.dev.yml up -d --build

The seeded vault has six organisations, nine accounts (checking, savings, money market, two
fixed deposits including one already matured, closed account), two-level categories, two years
of daily USD-based rates, six months of transactions (income, expenses, foreign purchases,
same- and cross-currency transfers, adjustments), and active/paused recurring templates whose
due occurrences are materialised. The same profile works on the host:
`mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=dev`.

## Docker Compose

   docker compose up --build

If the Compose plugin is missing, use `docker-compose up --build`.

Frontend http://localhost:8081. Backend http://localhost:8080. MongoDB on 27017.

## Verify

   mvn -f backend/pom.xml test
   mvn -f backend/pom.xml -DskipTests package
   npm --prefix frontend run build
   npm --prefix frontend test -- --run

## Known gaps

- Backend CORS is not configured. Use the Vite or nginx `/api` proxy, which keeps requests same-origin.
- Existing databases need a one-time migration to drop CASH: `db.accounts.updateMany({type:'CASH'}, {$set:{type:'CHECKING'}})`.
- Docker Compose and the Dockerfiles are unverified here.
- Net-worth history excludes archived accounts because account status history is not stored.
- The UI is verified by component tests plus a scripted headless-browser pass; there is no committed end-to-end browser suite.

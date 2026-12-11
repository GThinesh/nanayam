# நாணயம் (Nanayam)

Personal finance for a single user holding assets in SEK, LKR, and USD. Spring Boot backend, React SPA, MongoDB.

## Status

The backend and SPA run against MongoDB. The backend builds and 40 tests pass, the frontend builds and 31 tests pass, and every screen reads live data. The SPA signs in with the single vault password, lists and creates accounts (savings, checking, money market, fixed deposit), records transactions, manages categories, shows fixed-deposit accrual, and writes display settings. Docker Compose is included but was not run here, and no deployment was performed.

## Layout

- `backend/` Spring Boot 4.2 on Java 17, Maven
- `frontend/` React 19 and Vite 8, TypeScript, Vitest
- `docs/data-model.html` ER diagram and data model
- `docs/design/` approved static design templates and four palettes
- `docker-compose.yml` MongoDB, backend, frontend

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

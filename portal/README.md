# Risqora Unified Company Portal

A single-sign-on (SSO) launcher and identity broker that connects **SafeClick** (`safeclick_web`), **Risqora LMS** (`lms`), and any future applications added via `portal/config/apps.json` or the **Configure Apps** UI.

## How Single Sign-On Works

1. User signs in **once** on the Unified Portal (`http://localhost:4000` in Docker, or `http://localhost:4001` in Vite dev mode) with their existing SafeClick or LMS credentials.
2. The Portal Server verifies credentials against the configured product endpoints:
   - **SafeClick Instance Server**: `POST http://127.0.0.1:9091/api/sso/verify-credentials` (with `X-Portal-Secret`)
   - **LMS Backend**: `POST http://127.0.0.1:5000/api/auth/tenant-login`
3. When the user clicks **Launch** on any product or module card:
   - The Portal mints a short-lived (60s) HS256 JWT signed with `PORTAL_SSO_SECRET` (`iss: "risqora-portal"`, `aud: <app.sso.audience>`).
   - **SafeClick** receives `GET http://localhost:9091/sso/login?token=<jwt>&next=<route>`, verifies the JWT, creates the `"safeclick"` session cookie, and redirects directly to the target SafeClick page.
   - **Risqora LMS** receives `GET http://localhost:3001/sso?sso_token=<jwt>&next=<route>`, exchanges it via `POST /api/auth/sso-exchange`, stores the standard LMS JWT in `localStorage`, and navigates directly to the target LMS route.

## Running with Docker (Recommended)

```bash
cd portal
docker compose up -d --build
```

- Portal UI & API: **http://localhost:4100** (configurable via `PORTAL_PORT`, e.g. `PORTAL_PORT=4000 docker compose up -d`)
- `./config:/app/config` is mounted as a volume so changes made via **Configure Apps** persist directly to `portal/config/apps.json`.
- `DOCKER_HOST_ALIAS=host.docker.internal` lets the containerized portal reach SafeClick (`:9091`) and LMS (`:5000`) running on the host or in sibling compose stacks. If LMS/SafeClick share a Docker network, override `SAFECLICK_INTERNAL_BASE_URL` or `LMS_INTERNAL_BASE_URL`.

## Running Locally (Without Docker)

```bash
# 1. SafeClick (Instance Server on :9091)
cd safeclick_web && go run . --mode instance

# 2. LMS Backend (:5000) & Tenant UI (:3001)
cd lms/LMS-Backend && npm start
cd lms/tenant-ui && npm run dev

# 3. Unified Portal Server (:4000) & Client (:4001)
cd portal/server && npm run dev
cd portal/client && npm run dev
```

## Adding New Applications

Add applications either through the **Configure Apps** button in the portal header or directly in `portal/config/apps.json`:

- `launchUrl`: Use `{{sso_token}}` where the signed JWT should be placed (e.g., `https://new-app.company.com/sso?sso_token={{sso_token}}`).
- `sso.strategy`:
  - `jwt_query` — appends/interpolates the signed JWT into the launch URL.
  - `jwt_post` — auto-submits an HTTP `POST` form with `sso_token`.
  - `direct` — opens the URL directly without issuing an SSO token.
- `sso.verifyCredentialsUrl` (optional): Allows users to log into the Unified Portal using that new app's credentials as well.

# Risqora Unified Company Portal

A single-sign-on (SSO) launcher and centralized identity provider backed by **PostgreSQL 16** (`risqora_portal`) that connects **SafeClick** (`safeclick_web`), **Risqora LMS** (`lms`), and any future applications configured in `portal/config/apps.json`.

It includes two separate React applications:
1. **User Portal UI** (`portal/client`, dev `:4001`, prod `/`) — where provisioned users sign in once and launch SafeClick, LMS, and connected modules via SSO.
2. **Super Admin React UI** (`portal/super-admin`, dev `:4002`, prod `/super-admin`) — a dedicated admin console where the Super Admin creates and manages portal user accounts, assigns workspaces, resets passwords, and controls per-user app permissions.

## How Authentication & Single Sign-On Work

1. **Centralized Portal PostgreSQL Database (`postgres:16-alpine` in `portal/docker-compose.yml`)**:
   - Users authenticate directly against the Portal PostgreSQL database (`POST /api/auth/login`) using scrypt-hashed passwords rather than calling SafeClick or LMS credential endpoints individually.
   - On first startup, the server creates the schema (`workspaces`, `users`, `user_workspaces`, `user_apps`) and seeds a default `Risqora` workspace and a `super_admin` account (`PORTAL_SUPER_ADMIN_EMAIL` / `PORTAL_SUPER_ADMIN_PASSWORD`, defaulting to `superadmin@risqora.io` / `SuperAdmin@123!`).
2. **Super Admin User Provisioning (`portal/super-admin`)**:
   - Super Admins sign into `/super-admin` (or `http://localhost:4002` in dev mode) via `POST /api/super-admin/auth/login`.
   - From the Super Admin UI, they can create user accounts, set roles (`user`, `tenant_admin`, `admin`, `system_admin`, `super_admin`), assign workspaces (with optional LMS `tenant_id` and SafeClick `org`), control allowed apps, activate/suspend users, and reset passwords.
3. **One-Click Product SSO Launch**:
   - When a user clicks **Launch** on any product or module card, the Portal mints a short-lived (60s) HS256 JWT signed with `PORTAL_SSO_SECRET` (`iss: "risqora-portal"`, `aud: <app.sso.audience>`).
   - **SafeClick** receives a short-lived signed form POST, validates it, finds the local user by username/email, creates its existing `"safeclick"` session cookie, and redirects to the requested page.
   - **Risqora LMS** receives `GET http://localhost:3001/sso?sso_token=<jwt>&next=<route>`, exchanges it via `POST /api/auth/portal-login`, stores the standard LMS JWT in `localStorage`, and navigates to the requested LMS route.

## Running with Docker (Recommended)

```bash
cd portal
docker compose up -d --build
```

- PostgreSQL 16 DB: `localhost:5432` (service `postgres`, persistent volume `portal-pgdata`)
- User Portal UI & API: **http://localhost:4100** (configurable via `PORTAL_PORT`)
- Super Admin Console: **http://localhost:4100/super-admin**
- `./config:/app/config` persists `apps.json`.

## Running Locally (Without Full Portal Container)

```bash
# 1. Start PostgreSQL 16 from docker-compose
cd portal && docker compose up -d postgres

# 2. Unified Portal Server (:4000)
cd portal/server && npm run dev

# 3. User Portal React UI (:4001)
cd portal/client && npm run dev

# 4. Super Admin React UI (:4002)
cd portal/super-admin && npm install && npm run dev
```

### Existing app sign-in handoff

Portal login opens SafeClick or LMS without asking for the app password again.
Each app validates a short-lived portal handoff and creates its native session.
SafeClick creates a missing instance login with the standard User role; locked
or suspended SafeClick accounts are rejected. LMS requires an existing active
account and active tenant with login enabled. The Portal never writes cookies
for another host.

Set the same high-entropy `PORTAL_SSO_SECRET` in the Portal server, the
SafeClick server, and the LMS backend. The Portal value is read from
`portal/server/.env` when running locally and from the Portal container
environment in Docker. Add it to SafeClick's server environment and to
`lms/LMS-Backend/.env`; a blank value disables the handoff in either app.
For LMS access, an existing LMS user must have the same email. If that email
belongs to more than one LMS tenant, the portal workspace's LMS tenant ID is
used to select the account.

## Adding New Applications

Add applications either through the **Configure Apps** button in the portal header or directly in `portal/config/apps.json`:

- `launchUrl`: Use `{{sso_token}}` where the signed JWT should be placed (e.g., `https://new-app.company.com/sso?sso_token={{sso_token}}`).
- `sso.strategy`:
  - `jwt_query` — appends/interpolates the signed JWT into the launch URL.
  - `jwt_post` — auto-submits an HTTP `POST` form with `sso_token`.
  - `direct` — opens the URL directly without issuing an SSO token.

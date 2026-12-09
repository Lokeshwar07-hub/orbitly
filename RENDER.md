# Orbitly on Render

This guide deploys the existing Vite frontend as a Render Static Site and the Express API as a Render Web Service. It does not create Render resources or run a deployment.

## 1. Create the PostgreSQL database

Create a Render Postgres database in the same region as the backend service. Copy its **Internal Database URL** into the backend's `DATABASE_URL` environment variable. Render recommends internal connections for services in the same region; do not commit the URL.

## 2. Backend Web Service

Create a native Node Web Service from this repository with these settings:

| Setting | Value |
| --- | --- |
| Root Directory | `backend` |
| Build Command | `npm ci --include=dev && npm run build` |
| Pre-Deploy Command | `npm run db:migrate:deploy` |
| Start Command | `npm start` |
| Health Check Path | `/api/health/ready` |
| Node version | `22.12.0` (set `NODE_VERSION`) |

The build includes development dependencies because TypeScript compilation and Prisma Client generation use build tools from `devDependencies`. The server listens on Render's `PORT` and binds to `0.0.0.0`.

Set these backend environment variables in Render:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Render Postgres **Internal Database URL** |
| `SESSION_SECRET` | A unique random secret of at least 32 bytes; generate with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"` |
| `CORS_ORIGINS` | Exact frontend origin, e.g. `https://orbitly-frontend.onrender.com` (no path or trailing slash) |
| `TRUST_PROXY_HOPS` | `1` for Render's TLS-terminating proxy; do not expose the app directly outside Render's proxy |
| `SESSION_COOKIE_SAME_SITE` | `none` when using the separate default `*.onrender.com` frontend and backend hostnames; production cookies are Secure |
| `NODE_VERSION` | `22.12.0` |

Render sets `PORT` automatically; do not set a fixed port. The app has a liveness endpoint at `/api/health/live`; Render's readiness check at `/api/health/ready` also verifies PostgreSQL connectivity.

### Database migrations

The pre-deploy command runs `prisma migrate deploy` from the backend directory, using the configured Prisma 7 project config and `DATABASE_URL`. It applies committed pending migrations; it does not create migrations. Review migration SQL and take/verify a database backup before deploying schema changes. Do not use `db:migrate:dev`, `migrate reset`, or `db push` against production.

Render's pre-deploy command requires a paid service plan. If unavailable, deploy only after running the same migration command once from a controlled Render Shell/release environment with the production `DATABASE_URL`:

```sh
npm run db:migrate:status
npm run db:migrate:deploy
```

Run the migration before starting code that requires the new schema, and ensure only one deployment migration runs at a time.

## 3. Frontend Static Site

Create a Render Static Site from the same repository:

| Setting | Value |
| --- | --- |
| Root Directory | `frontend` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |
| Node version | `22.12.0` (set `NODE_VERSION`) |

Set this build-time environment variable:

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | `https://<backend-service>.onrender.com/api/v1` |
| `NODE_VERSION` | `22.12.0` |

Replace the example API URL with the backend service's actual HTTPS URL. `ORBITLY_BACKEND_ORIGIN` is only for the local Vite development proxy and is not used by the deployed static site. Vite embeds `VITE_API_BASE_URL` at build time, so redeploy the frontend after changing it.

In the Static Site's **Redirects/Rewrites**, add:

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | Rewrite |

This SPA fallback lets React Router serve direct loads and refreshes on routes such as `/dashboard` and `/organizations/...`.

After both service URLs are known, set `CORS_ORIGINS` to the exact frontend origin, then redeploy the backend. Keep credentialed requests enabled by the existing client and do not use a wildcard origin.

## 4. Session cookie domains

The default Render frontend and API URLs are different origins. The backend already supports credentialed CORS and secure production cookies. `SESSION_COOKIE_SAME_SITE=none` is needed when the browser treats those hosts as cross-site; browsers may still restrict third-party cookies. For the most reliable browser session behavior, use custom frontend/API hostnames under the same site (for example, `app.example.com` and `api.example.com`) and set `SESSION_COOKIE_SAME_SITE=lax`. Keep `TRUST_PROXY_HOPS=1` so Express can recognize Render's HTTPS forwarding for Secure cookies.

## 5. Post-deploy checks

1. Confirm the backend deploy and `/api/health/ready` succeed.
2. Open the frontend root and refresh a nested React Router URL.
3. In a browser, verify the frontend's HTTPS API requests, credentialed CORS, CSRF bootstrap, and session cookie behavior.
4. Confirm the session cookie is HttpOnly, Secure, and has the configured SameSite value. Never include tokens, cookies, or database credentials in logs or screenshots.

Creating services, setting secrets, applying production migrations, and confirming browser behavior remain manual Render operations.

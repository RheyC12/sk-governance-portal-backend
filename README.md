# SK Governance Portal — Backend Demo

**Rhey Christian S. Verunque** · [Portfolio](https://rheyverunque-portfolio.vercel.app/) · [Frontend repository](https://github.com/RheyC12/sk-governance-portal-frontend)

An independently runnable portfolio demonstration of a civic services API built with Node.js 22, Express, PostgreSQL, Prisma, Zod, and JWT. It uses fictional accounts and records only. This is a local demo, not an operational system or a production deployment.

## Features

- Password-hashed demo accounts with one-hour JWTs and server-enforced `ADMIN`, `STAFF`, and `YOUTH` roles.
- Searchable, paginated youth registry endpoints.
- Event creation, capacity-safe registration, duplicate prevention, opaque QR ticket tokens, and one-time attendance scans.
- Youth-owned ticket recovery with atomic ticket invalidation and a ban on reissue after check-in.
- Education assistance submissions with capacity reservations, oldest-first waitlist promotion after rejection, and staff review.
- Dashboard aggregates, consistent JSON errors, request validation, health checks, and API documentation.

## Local setup

Requirements: Node.js 22+, npm, and Docker Desktop (or a locally managed isolated PostgreSQL instance). The API binds to `127.0.0.1:4000` by default. The Compose database binds only to loopback at port `55432` and stores data in a named Docker volume. Setting `HOST` to `0.0.0.0` exposes the demo on network interfaces, outside the default local security boundary.

```sh
cp .env.example .env
npm ci
docker compose up -d db
npm run db:generate
npm run db:migrate -- --name init
npm run db:seed
npm start
```

Repeatable seed and reset commands:

```sh
npm run db:seed
npm run db:reset:demo
```

`db:seed` upserts the fictional accounts and fixtures. `db:reset:demo` deletes every row in the dedicated database and recreates the fixtures atomically. Both scripts require loopback PostgreSQL as user `portfolio` and database `sk_governance_portfolio`, and refuse to run when `NODE_ENV=production`. Keep these values scoped to the dedicated local Compose database.

On PowerShell, use `Copy-Item .env.example .env` for the first command. The example JWT secret is a local placeholder; replace it with a random value for local use. Never use demo credentials or example secrets outside this local demo.

Demo accounts all use password `Demo-Only-Change-Me-2026!`:

| Role | Email |
| --- | --- |
| Admin | `admin@example.test` |
| Staff | `staff@example.test` |
| Youth | `youth.one@example.test` |
| Youth | `youth.two@example.test` |
| Youth | `youth.three@example.test` |
| Youth | `youth.four@example.test` |

API base: `http://127.0.0.1:4000/api` (also reachable as `http://localhost:4000/api`). Health check: `GET /api/health`.

## Verification

```sh
npm test
```

Route tests use a deterministic fake data layer. Database integration tests run only when `RUN_DB_INTEGRATION=1` and `DATABASE_URL` points to a local PostgreSQL database named exactly `sk_governance_portfolio_test`. CI provisions this isolated database, applies migrations, and runs the integration suite. Never point these tests to shared, staging, or production databases.

For a local integration run, provision an isolated database called `sk_governance_portfolio_test`, apply migrations with its connection string, then run `RUN_DB_INTEGRATION=1 npm test` (PowerShell: `$env:RUN_DB_INTEGRATION='1'; npm test`).

## Engineering notes

- [API contract](docs/api.md)
- [Architecture and security boundaries](docs/architecture.md)
- [Reliability case study](docs/reliability-case-study.md)
- [Prisma data model](prisma/schema.prisma)

All seed records, addresses, application statements, and accounts are fictional. QR tickets contain random bearer tokens; only SHA-256 digests are stored. No actual youth documents or file uploads are implemented. Assistance review is a workflow demonstration, not a real eligibility or financial decision service.

## Scope and limitations

Password reset, email delivery, account self-registration, refresh tokens, audit log retention, file uploads, deployment configuration, and production hardening are outside this demo. JWT revocation is not implemented; access ends at token expiry. Demo accounts are intentionally insecure and must never be exposed as a real service.

The existing curated event-time regression sample, tests, reliability case study, and CI setup are preserved. No original operational repository history, production or staging connections, constituent data, exports, credentials, recovery scripts, URLs, or private photographs are used.

No open-source license is granted by this README; contact the author for reuse permissions.

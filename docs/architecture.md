# Architecture and security boundaries

```mermaid
flowchart LR
  Client[React demo client] -->|HTTPS in deployment / JSON locally| API[Express API]
  API --> Headers[Helmet, CORS, body limits, rate limiting]
  Headers --> Auth[JWT authentication and role middleware]
  Auth --> Zod[Zod request validation]
  Zod --> Routes[Feature routes]
  Routes --> Tx[Prisma transactions and row locks]
  Tx --> PG[(Isolated PostgreSQL)]
  Routes --> Ticket[Random QR token; stored as digest]
  CI[GitHub Actions] --> DBTest[Disposable PostgreSQL integration DB]
  DBTest --> API
```

## Trust boundaries

- The browser is untrusted. Route hiding is not authorization; role and linked-profile checks run in the API.
- JWTs carry a subject and role, use HS256, and expire. Use a high-entropy local secret; production key rotation, refresh, and revocation are not implemented.
- Inputs are size-limited, validated at the route boundary, and return a stable error envelope. Internal exceptions are not returned to clients.
- Capacity and duplicate rules are enforced through unique constraints, row locks, and atomic transactions so parallel requests cannot bypass UI checks.
- QR codes encode bearer tokens. Only hashes are persisted, but screenshots and logs must not capture issued tokens. The demo does not bind tickets to a device.
- The Compose database is local and loopback-only. CI runs a separate disposable PostgreSQL service. Do not point either at an operational database.
- The API listens on `127.0.0.1` by default. Changing `HOST` to a non-loopback interface exposes the demo to other devices on that network; do so only in a trusted, isolated environment.
- Runtime configuration and database command entry points reject every target except loopback PostgreSQL (ports 5432/55432), the synthetic `portfolio` / `portfolio_local_only` credentials, and explicitly named demo or test databases. Production mode and unexpected URL parameters are refused before a Prisma client or migration command is opened. Reset is limited to the dedicated demo database and reseeds synthetic fixtures inside one transaction.

## Data minimization

Fixtures use `.test` emails, fictional names, generic sample neighborhoods, and synthetic application text. The schema contains no government identifiers, birth dates, contact numbers, uploaded documents, or actual records. Assistance applications demonstrate workflow states only.

## Operational limits

This repository has no production deployment, TLS termination, secrets manager, monitoring, audit retention, account recovery, or malware-scanned upload pipeline. The demo JWT key and shared seed password are not suitable for any public service. The API does not claim legal, privacy, or production security certification.

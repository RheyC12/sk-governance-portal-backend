# SK Governance Portal | Backend engineering samples

**Rhey Christian S. Verunque** · [Portfolio](https://rheyverunque-portfolio.vercel.app/) · [Frontend samples](https://github.com/RheyC12/sk-governance-portal-frontend)

## Project overview

The original backend powers a civic-technology platform designed to support 563 registered youth and manage community events, educational assistance, governance information, and administration. This curated portfolio edition contains a selected event-time utility from the private operational API, condensed regression tests, and a high-level reliability case study.

It is **not** the full Express API or a deployable production clone. No database connection, live endpoint, user records, or credentials are included.

## Original application stack

Node.js · Express 5 · PostgreSQL · Prisma 6 · Zod 4 · JWT · bcryptjs · REST APIs · Node test runner

## Engineering highlights

| Evidence | What it demonstrates |
| --- | --- |
| `src/lib/eventTime.js` | Correct time-zone interpretation, fallback logic, and boundary comparisons |
| `src/lib/eventTime.test.js` | Deterministic synthetic tests, including exact event-end boundaries |
| [Reliability case study](docs/reliability-case-study.md) | Reasoning about concurrent requests, database integrity, and regression testing |

## Original architecture

```mermaid
flowchart LR
  F[React frontend] -->|REST / JSON| E[Express API]
  E --> V[Authentication and validation]
  V --> S[Feature routes and services]
  S --> P[Prisma]
  P --> D[(PostgreSQL)]
```

## Run the samples

Prerequisite: Node.js 22 or newer. No external dependencies or database required.

```sh
npm test
```

The curated suite contains 7 regression tests. See the Actions tab for remote CI results, when available.

## Scope and confidentiality

The original system remains private. This edition intentionally excludes personal data, account information, production configuration, deployment scripts, and operational Git history. The concurrency case study summarizes historical internal engineering notes; the integration suite itself is not included or rerun here. No open-source license is granted by this README; contact the author for reuse permissions.

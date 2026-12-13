# Ledgerly — Software Design Documents (SDD)

## 1. Purpose

The SDDs describe **how** each feature is designed and implemented. The
[FSDs](../fsd/README.md) describe **what** the feature must do; the SDDs map
those requirements to architecture, APIs, data access, components, security,
and tests.

| Field | Value |
| --- | --- |
| Product | Ledgerly — expense tracker |
| Document set | Software Design Documents |
| Version | 1.1 |
| Date | December 13, 2026 |
| Status | Implemented — milestones 1–3 |
| Process | [FSD → SDD → code → tests → commit & push](../PROCESS.md) |

## 2. Document map

| SDD | FSD | Scope |
| --- | --- | --- |
| [001 — Authentication](./001-authentication.md) | [FSD 001](../fsd/001-authentication.md) | Sessions, auth APIs, guards, forms |
| [002 — Accounts](./002-accounts.md) | [FSD 002](../fsd/002-accounts.md) | Account model, CRUD APIs, dialogs, cards |
| [003 — Transactions](./003-transactions.md) | [FSD 003](../fsd/003-transactions.md) | Transaction model, categories, atomic balance sync, APIs, UI |
| [004 — Dashboard](./004-dashboard.md) | [FSD 004](../fsd/004-dashboard.md) | Server data assembly, metrics, activity rendering |
| [005 — Platform](./005-platform.md) | [FSD 005](../fsd/005-platform.md) | Docker, migrations, health, configuration |
| [006 — Persistence](./006-persistence.md) | [FSD 006](../fsd/006-data-model.md) | Prisma client, schema access, integrity, seeding |
| [007 — Security](./007-security.md) | [FSD 007](../fsd/007-security.md) | Authorization, secret handling, threat controls |

## 3. Design baseline

| Concern | Decision |
| --- | --- |
| Rendering | Next.js 16 App Router; server components for data, client components for interaction |
| API style | Route Handlers under `src/app/api/**`, JSON request/response |
| Data access | Prisma 6 with generated client at `src/generated/prisma` |
| Validation | Zod schemas in `src/lib/validation.ts` |
| Auth | Custom email/password + HS256 JWT in an httpOnly cookie (`jose`, `bcryptjs`) |
| Money | PostgreSQL `numeric(14,2)`, serialized as strings, rounded to 2 decimals |
| Authorization | Every read/write scoped by `userId`; foreign resources return `404` |
| Mutations | Account/transaction invariants enforced inside Prisma transactions |
| Tests | Vitest unit/route tests; DB integration and E2E in progress ([process](../PROCESS.md)) |
| Delivery | Docker Compose: db + migrate + app |

## 4. Conventions

- SDD filenames are numbered to match the FSD reading order.
- Requirement IDs (`FR-AUTH-01`, etc.) are referenced in every SDD.
- File paths are repository-relative (for example
  `src/app/api/auth/login/route.ts`).
- Sequence diagrams use Mermaid.
- Each SDD includes a testing plan and a traceability table.
- Update the SDD in the same change as the implementation.

## 5. Change history

| Version | Date | Change |
| --- | --- | --- |
| 1.0 | 2026-12-12 | Initial SDD set for implemented features |
| 1.1 | 2026-12-13 | Per-user custom categories, default category, Vitest baseline |

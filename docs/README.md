# Ledgerly Documentation

Functional and technical documentation for the Ledgerly expense tracker.

**Delivery process:** [FSD → SDD → code → tests → commit & push](./PROCESS.md)

## Feature-wise FSD

The FSD describes **what** each feature must do.

| Document | Scope |
| --- | --- |
| [FSD Index & System Overview](./fsd/README.md) | Product scope, architecture, roles, routes, shared rules, NFRs, limitations, roadmap |
| [Authentication](./fsd/001-authentication.md) | Registration, login, logout, sessions, route protection |
| [Accounts](./fsd/002-accounts.md) | Account types, currencies, balances, creation, deletion |
| [Transactions](./fsd/003-transactions.md) | Income/expense entry, categories, validation, atomic balance sync, deletion |
| [Dashboard](./fsd/004-dashboard.md) | Summary metrics, recent activity, account cards, empty states |
| [Platform & Operations](./fsd/005-platform.md) | Health checks, migrations, 404, Docker, environment, seed data |
| [Data Model](./fsd/006-data-model.md) | ERD, tables, enums, constraints, indexes, integrity rules |
| [Security & Privacy](./fsd/007-security.md) | Sessions, authorization, threat notes, security gaps |

The previous single-document FSD is kept at [`FSD.md`](./FSD.md) as a stub for
older links; its full v1.0 content remains in Git history.

## Feature-wise SDD

The SDD describes **how** each feature is designed and implemented, with a test
plan and requirement traceability.

| Document | Scope |
| --- | --- |
| [SDD Index](./sdd/README.md) | Design baseline, conventions, document map |
| [Authentication](./sdd/001-authentication.md) | JWT sessions, auth APIs, guards, auth forms |
| [Accounts](./sdd/002-accounts.md) | Account data access, CRUD APIs, dialogs, cards |
| [Transactions](./sdd/003-transactions.md) | Atomic balance sync, transaction/category APIs, entry UI |
| [Dashboard](./sdd/004-dashboard.md) | Server queries, derived metrics, rendering, empty states |
| [Platform](./sdd/005-platform.md) | Docker stages, Compose orchestration, health, migrations, seed |
| [Persistence](./sdd/006-persistence.md) | Prisma client, schema, constraints, transactions, serialization |
| [Security](./sdd/007-security.md) | Threat model, authorization, secret handling, security testing |

## Source of truth

This documentation reflects the code in this repository at **December 13, 2026**.
If behavior changes, update the relevant FSD and SDD in the same change as the
code, following the [process](./PROCESS.md).

Useful cross-references:

- [Project README](../README.md)
- [Prisma schema](../prisma/schema.prisma)
- [Validation schemas](../src/lib/validation.ts)
- [Docker setup](../docker-compose.yml)

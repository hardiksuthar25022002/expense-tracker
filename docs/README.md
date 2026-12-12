# Ledgerly Documentation

Functional and technical documentation for the Ledgerly expense tracker.

## Feature-wise FSD

| Document | Scope |
| --- | --- |
| [FSD Index & System Overview](./fsd/README.md) | Product scope, architecture, roles, routes, shared rules, NFRs, limitations, roadmap |
| [Authentication](./fsd/001-authentication.md) | Registration, login, logout, sessions, route protection |
| [Accounts](./fsd/002-accounts.md) | Account types, currencies, balances, creation, deletion |
| [Transactions](./fsd/003-transactions.md) | Income/expense entry, validation, atomic balance sync, deletion |
| [Dashboard](./fsd/004-dashboard.md) | Summary metrics, recent activity, account cards, empty states |
| [Platform & Operations](./fsd/005-platform.md) | Health checks, migrations, 404, Docker, environment, seed data |
| [Data Model](./fsd/006-data-model.md) | ERD, tables, enums, constraints, indexes, integrity rules |
| [Security & Privacy](./fsd/007-security.md) | Sessions, authorization, threat notes, security gaps |

The previous single-document FSD is kept at [`FSD.md`](./FSD.md) as a stub for
older links; its full v1.0 content remains in Git history.

## Source of truth

This documentation reflects the code in this repository at **December 12, 2026**.
If behavior changes, update the relevant feature FSD in the same change as the
code.

Useful cross-references:

- [Project README](../README.md)
- [Prisma schema](../prisma/schema.prisma)
- [Validation schemas](../src/lib/validation.ts)
- [Docker setup](../docker-compose.yml)

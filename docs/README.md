# Ledgerly Documentation

Functional and technical documentation for the Ledgerly expense tracker.

| Document | Description |
| --- | --- |
| [Functional Specification (FSD)](./FSD.md) | Complete specification of every feature built through the transactions milestone. |

## What's covered

The FSD documents the application as implemented today:

1. **Authentication** — registration, login, logout, sessions, route protection.
2. **Accounts** — cash, bank, card, savings, wallet, investment, and other accounts.
3. **Transactions** — income and expenses linked to accounts, with automatic balance updates.
4. **Dashboard** — balances, monthly spending, transaction count, recent activity, empty states.
5. **Platform** — APIs, data model, validation, security, Docker deployment, seed data, known limitations, and roadmap.

## Source of truth

This documentation reflects the code in this repository at **December 12, 2026**. If behavior changes, update the FSD in the same change as the code.

Useful cross-references:

- [Project README](../README.md)
- [Prisma schema](../prisma/schema.prisma)
- [Validation schemas](../src/lib/validation.ts)
- [Docker setup](../docker-compose.yml)

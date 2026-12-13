# Engineering Process

## 1. Purpose

Every change to Ledgerly follows one lifecycle:

```text
FSD → SDD → Code → Tests → Commit & Push
```

The process makes behavior explicit before implementation, records design
decisions, and prevents untested or undocumented changes from reaching `main`.
It applies to features, behavior changes, schema changes, and security-relevant
fixes. Documentation-only edits still pass the link/document checks.

**Core rule:** no implementation starts until the FSD and SDD are written, and
nothing is committed until the required tests pass.

---

## 2. Lifecycle at a glance

```mermaid
flowchart LR
  A["1. FSD<br/>what & why"] -->|"G1: testable requirements"| B["2. SDD<br/>how"]
  B -->|"G2: design review"| C["3. Code<br/>implementation"]
  C -->|"G3: builds & matches design"| D["4. Tests<br/>unit / integration / E2E"]
  D -->|"G4: green & traced"| E["5. Commit & Push"]
```

| Stage | Artifact | Gate |
| --- | --- | --- |
| 1. FSD | `docs/fsd/00N-*.md` | Requirements are testable and accepted |
| 2. SDD | `docs/sdd/00N-*.md` | Design covers every requirement and test plan |
| 3. Code | Source, schema, migrations | Typecheck/build pass; matches SDD |
| 4. Tests | Unit/integration/E2E suites | All required tests pass |
| 5. Commit & push | Git commit on `main`/branch | DoD complete; remote updated |

---

## 3. Stage 1 — Functional specification (FSD)

**Input:** user request, bug report, product decision, or technical constraint.

**Activities**

1. Identify the affected feature document in `docs/fsd/`.
2. Assign or reuse requirement IDs (`FR-AUTH-01`, `FR-TXN-03`, …).
3. Describe actors, flows, validation, errors, edge cases, and acceptance
   criteria.
4. State scope and non-goals; update routes, data model, or security docs if
   cross-cutting.
5. Link related FSD/SDD documents.

**Deliverable:** updated FSD with testable acceptance criteria.

**Gate G1 — ready for design**

- [ ] Every behavior has a requirement ID or numbered section.
- [ ] Acceptance criteria are observable and testable.
- [ ] Errors, empty states, permissions, and boundaries are specified.
- [ ] Scope and non-goals are explicit.
- [ ] Cross-cutting impact (data, security, ops) is identified.
- [ ] Relative links resolve.

**Do not:** write implementation code or choose libraries in the FSD beyond
constraints needed to define behavior.

---

## 4. Stage 2 — Software design (SDD)

**Input:** approved FSD.

**Activities**

1. Create or update the matching `docs/sdd/00N-*.md`.
2. Record architecture, components, data changes, API contracts, and sequence
   flows.
3. Specify validation, authorization, error mapping, concurrency, and
   serialization.
4. Define the test plan (unit, integration, E2E, security, migration).
5. Map each FSD requirement to implementation files and planned tests.
6. List risks, alternatives considered, and open questions.

**Required SDD sections**

| Section | Content |
| --- | --- |
| Scope & references | FSD link, requirement IDs, key decisions |
| Components | Files/modules and responsibilities |
| Data design | Schema/model changes, indexes, migrations |
| API/interface | Routes, inputs, outputs, status codes |
| Flows | Sequence/flow diagrams for critical paths |
| Validation & errors | Rules and error mapping |
| Security | Authn/authz, input/output, secrets |
| Testing plan | Unit, integration, E2E, security |
| Traceability | Requirement → code → tests |
| Risks | Limitations and follow-ups |

**Gate G2 — ready for code**

- [ ] Every FSD requirement maps to a design element.
- [ ] API/DB contracts are explicit, including error codes.
- [ ] Ownership and authorization are specified for every access path.
- [ ] Migration and rollback/forward-fix strategy is stated.
- [ ] Test plan covers success, failure, auth, and concurrency where relevant.
- [ ] Blocking open questions are resolved or explicitly deferred.

**Design changes during implementation** must update the SDD in the same change,
before the code is committed.

---

## 5. Stage 3 — Code

**Input:** approved SDD.

**Activities**

1. Implement in small, reviewable increments matching the SDD.
2. Reuse existing patterns: Zod validation, `getCurrentUser()`, `userId`
   scoping, Prisma transactions, shared constants/formatters.
3. Keep server/client boundaries intentional; do not leak secrets or Prisma
   types into client components.
4. Add migrations for schema changes; never edit applied migrations.
5. Update docs when behavior or design diverges.

**Gate G3 — ready for testing**

- [ ] TypeScript compiles (`tsc --noEmit` once the script exists).
- [ ] Production build succeeds.
- [ ] No secrets, real user data, or `.env` files are staged.
- [ ] Implementation matches the SDD (or the SDD was updated).
- [ ] Migrations apply cleanly to a fresh database.
- [ ] Existing behavior is preserved outside the agreed scope.

---

## 6. Stage 4 — Tests

**Input:** implementation matching the SDD test plan.

### Test layers

| Layer | Tool (target) | Scope |
| --- | --- | --- |
| Unit | Vitest | Validation schemas, formatters, pure calculations |
| Integration | Vitest + real PostgreSQL | Route handlers, Prisma, constraints, transactions |
| Component | Vitest + Testing Library | Forms, dialogs, error/pending states |
| E2E | Playwright | Register/login, accounts, transactions, dashboard |
| Security | Integration + E2E | 401/404, IDOR, cookie flags, escaping |
| Ops | Compose smoke | Migration, health, seed, 404, persistence |
| Docs | Link checker | All relative Markdown links |

### Required coverage by change type

| Change | Minimum tests |
| --- | --- |
| New/changed API | Success, validation failure, unauthenticated, foreign resource, ownership |
| New/changed model | Migration on empty DB, constraint/cascade, serialization |
| Balance/money logic | Exact decimals, rounding, concurrent updates, rollback |
| UI flow | Component or E2E for happy path + error/empty state |
| Bug fix | Regression test that fails before the fix |
| Security fix | Negative test proving the exploit is blocked |
| Docs only | Link validation and consistency review |

### Test-data rules

- Use a dedicated disposable database; never the real user database.
- Do not run `docker compose down -v` against a database with real accounts.
- Seed fixtures per test or reset between suites.
- Do not commit dumps, credentials, or production data.
- Tests must be deterministic: fixed clocks/IDs where time matters, no network
  dependencies.

### Gate G4 — ready to commit

- [ ] New/changed behavior has automated tests.
- [ ] All unit/integration tests pass.
- [ ] Required E2E/smoke tests pass.
- [ ] Regression test added for bug fixes.
- [ ] Documentation links pass.
- [ ] Test names reference requirement IDs where practical.
- [ ] Any manual-only verification is recorded in the SDD.

### Current baseline and bootstrap

The process was introduced after the initial app was built. A Vitest harness is
now in place with unit and route tests for category behavior and validation.

1. New code must add tests to the existing Vitest suite.
2. Database-backed integration tests and Playwright E2E are not wired yet; a
   change needing them must add the minimal harness or record a time-boxed
   exception in the SDD.
3. Backfill priority: transactions/balance math → auth/authorization →
   accounts → dashboard metrics → platform smoke.
4. Exceptions do not waive the requirement for security or balance-integrity
   tests.

---

## 7. Stage 5 — Commit & push

**Input:** code + tests + docs meeting G4.

**Commit rules**

1. Stage FSD, SDD, code, tests, and migrations together.
2. Use Conventional Commits:
   - `feat: …`, `fix: …`, `refactor: …`, `test: …`, `docs: …`, `chore: …`
   - Scope is optional: `feat(transactions): …`
3. The subject states the outcome; the body explains why and notes breaking
   changes or migrations.
4. Never commit `.env`, secrets, database dumps, or real user data.
5. Do not mix unrelated changes in one commit.

**Push rules**

1. Fetch/rebase or merge latest `main` before pushing.
2. Re-run the affected tests after resolving conflicts.
3. Push to `origin` and confirm the remote branch.
4. For multi-person work, prefer a feature branch + PR; the PR description links
   the FSD/SDD and lists test evidence.
5. A push is not “done” until the remote is updated and CI (once available) is
   green.

---

## 8. Definition of Done

A change is done only when all are true:

- [ ] FSD updated with requirement IDs and acceptance criteria.
- [ ] SDD updated with design, traceability, and test plan.
- [ ] Code follows the design and existing conventions.
- [ ] Schema migration committed and tested (if applicable).
- [ ] Automated tests cover success, failure, auth, and ownership.
- [ ] Typecheck/build pass.
- [ ] Docs links pass.
- [ ] No secrets, `.env`, or real user data committed.
- [ ] Commit message follows the convention.
- [ ] Changes pushed to the remote.

---

## 9. Traceability

Use stable requirement IDs and carry them through every artifact:

| Artifact | Example |
| --- | --- |
| FSD | `FR-TXN-03 — Balance synchronization` |
| SDD | Traceability table row for `FR-TXN-03` |
| Code | Handler/function comment or PR reference |
| Test | `it("FR-TXN-03: reverses expense on delete", …)` |
| Commit | `feat(transactions): sync account balances (FR-TXN-03)` |

If a requirement is dropped or changed, update the FSD, SDD, and tests in the
same change.

---

## 10. Exceptions and hotfixes

- **Urgent security incident:** apply the smallest fix, add a regression test,
  and update the FSD/SDD within the same working day. Record the exception in
  the commit body.
- **Trivial typo/docs fix:** skip stages 1–4 but still run link checks and use
  `docs:`/`chore:`.
- **Repeated exception:** fix the process or tooling instead of normalizing the
  exception.

---

## 11. Tooling roadmap

Available npm scripts:

| Script | Purpose |
| --- | --- |
| `typecheck` | `tsc --noEmit` |
| `test` | Vitest unit and route tests |
| `test:watch` | Vitest watch mode |

Target scripts:

| Script | Purpose |
| --- | --- |
| `test:integration` | Vitest against a disposable PostgreSQL database |
| `test:e2e` | Playwright |
| `docs:check` | Relative-link validation |
| `verify` | typecheck + test + build + docs check |

Target CI pipeline: install → generate Prisma client → typecheck → tests with a
PostgreSQL service → build → E2E smoke → docs check. CI must be required before
merge once available.

---

## 12. Checklist (copy for each change)

```text
Feature: __________            FSD: docs/fsd/____.md
Requirement IDs: __________    SDD: docs/sdd/____.md

[ ] FSD updated and accepted
[ ] SDD updated and reviewed
[ ] Code implemented per SDD
[ ] Migration added/tested (if needed)
[ ] Unit/integration tests added
[ ] E2E/security tests added (if needed)
[ ] Typecheck + build pass
[ ] Docs links pass
[ ] No secrets/real data staged
[ ] Conventional commit created
[ ] Pushed to origin
```

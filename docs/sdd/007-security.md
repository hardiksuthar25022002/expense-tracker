# SDD 007 — Security Architecture

## 1. Scope and references

Implements [FSD 007](../fsd/007-security.md): authentication/session security,
authorization enforcement, input/output handling, secret management, container
hardening, residual risks, and security testing.

| Concern | Decision |
| --- | --- |
| Authentication | Email + password, bcrypt cost 12 |
| Session | HS256 JWT, httpOnly cookie, 7 days |
| Authorization | Per-request user resolution + `userId` scoping |
| Foreign resources | `404` to avoid existence leaks |
| CSRF | `SameSite=Lax` + JSON APIs; no token |
| Input validation | Zod on all writes, server authoritative |
| Output | React escaping; no password hashes in responses |
| Secrets | Environment variables; `.env` excluded |
| Runtime | Non-root container; standalone Next.js |
| Security headers | Not configured (gap) |

---

## 2. Assets, actors, and trust boundaries

```mermaid
flowchart LR
  U["User browser"] -->|"HTTPS + session cookie"| N["Next.js app"]
  N -->|"Prisma / DATABASE_URL"| DB[("PostgreSQL")]
  N -->|"JWT_SECRET"| Env["Environment"]
  Attacker["Untrusted network"] -.->|"requests"| N
```

**Assets**

- Password hashes and session tokens.
- Financial account and transaction data.
- `JWT_SECRET` and database credentials.
- Integrity of account balances.

**Actors**

- Anonymous visitor.
- Authenticated user (only their own data).
- Operator with environment/DB access (trusted but high impact).

**Trust boundaries**

- Browser ↔ Next.js: all input untrusted.
- Next.js ↔ PostgreSQL: trusted network inside Compose; credentials grant full
  access.
- Process ↔ environment: secrets injected at runtime.

---

## 3. Authentication and session controls

| Control | Implementation | Notes |
| --- | --- | --- |
| Password hashing | `bcrypt.hash(password, 12)` | Cost 12 |
| Password verification | `bcrypt.compare` | Generic failure message |
| Token | `jose` `SignJWT`, HS256 | Subject = user ID |
| Expiry | 7 days (`exp` + cookie `maxAge`) | No sliding refresh |
| Cookie flags | `httpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in prod | No `Domain` |
| Secret validation | Missing/short secret throws | ≥32 chars |
| Logout | Cookie overwritten with `maxAge: 0` | No denylist |
| User resolution | Verify JWT, then DB lookup by `sub` | Deleted users lose access |

Residual session risks:

- A stolen/copied token works until expiry, even after logout.
- Changing `JWT_SECRET` invalidates every session (operational lever).
- No idle timeout, rotation, device list, or revocation.
- Login timing differs when the email is unknown (no dummy bcrypt compare).

---

## 4. Authorization enforcement

| Layer | Mechanism |
| --- | --- |
| Page guard | `dashboard/layout.tsx` redirects anonymous users |
| Auth pages | Redirect signed-in users to `/dashboard` |
| API guard | Each private handler calls `getCurrentUser()` and returns 401 |
| Account reads/writes | `where: { userId }` |
| Transaction reads/writes | `where: { userId }` |
| Category reads/writes | `where: { userId }`; duplicates scoped to user |
| Transaction creation | Verifies `account.findFirst({ id, userId })` |
| Foreign IDs | `404` (not 403) |
| Admin paths | None exist |

Rules for new endpoints:

1. Authenticate before parsing/using resources.
2. Scope every query by `userId`, never by client-supplied ownership.
3. Verify related records belong to the user before writing.
4. Return `404` for missing/foreign resources.
5. Never trust `userId` from the request body.

There is no database row-level security; these application filters are the only
isolation boundary.

---

## 5. Input and output handling

### Input

- JSON parsed with `await request.json()`; malformed body → 400.
- Zod schemas in `src/lib/validation.ts`; first issue returned with 400.
- Strings trimmed; email lowercased; description blank → `undefined`.
- Numbers coerced, bounded, and rounded before persistence.
- Enum values checked against shared allow-lists.
- Dates restricted to `YYYY-MM-DD` and parsed as UTC.
- Request body size is not explicitly limited (Next.js/platform default).

### Output

- Prisma `select` omits `password`.
- React escapes all rendered strings by default.
- No `dangerouslySetInnerHTML`.
- Decimal values serialized as strings.
- API errors are generic for unexpected failures; details go to server logs.
- Stack traces and Prisma errors are not returned to clients.

---

## 6. Secrets and configuration

| Secret | Storage | Exposure |
| --- | --- | --- |
| `JWT_SECRET` | `.env` / Compose env | App process |
| `DATABASE_URL` | `.env` / Compose env | App + migrate |
| Postgres password | `.env` / Compose env | db + migrate + app URL |

- `.env` is gitignored and excluded from Docker context.
- `.env.example` contains placeholders only.
- Build-time placeholders in the Dockerfile are not used at runtime.
- Compose refuses to start without `JWT_SECRET`.
- No secret manager/KMS; rotation is manual and invalidates sessions.
- Logs do not intentionally include passwords/tokens, but error objects could
  contain connection details.

---

## 7. Container and platform hardening

Implemented:

- Runtime runs as non-root `nextjs` (UID/GID 1001).
- Multi-stage build excludes dev dependencies and source from the runner.
- Only ports 3000/5432 are published (5432 for local tooling).
- `NODE_ENV=production` in the runner.
- Healthcheck has no auth and only reveals DB availability.
- Database data lives in a named volume.

Missing / recommended:

- Run behind TLS termination (required for `Secure` cookies).
- Add security headers: CSP, HSTS, `X-Content-Type-Options`,
  `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`,
  `Permissions-Policy`.
- Remove the public database port in production.
- Add rate limiting at the edge/app.
- Use a secret manager and rotate credentials.
- Pin image digests and scan images/dependencies.
- Add resource limits and a read-only root filesystem where feasible.

---

## 8. Threat model and residual risk

| Threat | Mitigation | Residual risk |
| --- | --- | --- |
| Credential stuffing / brute force | bcrypt; generic errors | No rate limit/lockout |
| Password database leak | bcrypt cost 12 | Offline cracking possible |
| Session theft via XSS | httpOnly; React escaping | No CSP; third-party scripts none |
| CSRF | SameSite=Lax; JSON APIs | No token; Lax permits top-level GET (no state-changing GETs) |
| IDOR | `userId` scoping; 404 | App-level only |
| SQL injection | Prisma parameterization | None known |
| Account enumeration | Generic login error | Register 409 reveals existing email |
| Token replay after logout | Cookie cleared | Copied JWT valid until expiry |
| Privilege escalation | No roles; ownership checks | Compromised user session = that user's data |
| Balance tampering | Server validation + atomic updates | Direct DB/env access bypasses |
| DoS via expensive queries | Small personal dataset | No rate limits or query budgets |
| Log leakage | Generic client errors | Server logs may contain sensitive details |
| Dependency compromise | Lockfile | No automated audit/scan |

---

## 9. Security testing plan

### Unit

- JWT sign/verify round-trip; tampered, expired, wrong-algorithm tokens.
- Secret length validation.
- Cookie flags per environment.
- Validation rejects unknown enums, oversized strings, invalid dates.
- Password hash is never included in serialized users.

### Integration

For every private endpoint:

- No cookie → 401.
- Invalid/tampered/expired cookie → 401.
- User A cannot read/update/delete User B's account/transaction (404).
- Transaction creation with a foreign `accountId` → 404 and no writes.
- `userId` in a request body is ignored.
- Response bodies contain no `password`.
- Duplicate email/name paths return 409 without internal details.
- Malformed JSON → 400; oversized/invalid payloads → 400.
- Account delete cascade verified.

### E2E / browser

- Session cookie is `HttpOnly` and `SameSite=Lax` (and `Secure` in production).
- Logout then back button cannot render protected data without re-login.
- Rendered user content is escaped (XSS probe in account name/description).
- CSRF probe: cross-site form POST without JSON is not accepted.
- Security headers present in production (once added).

### Operational

- `docker compose config` fails without `JWT_SECRET`.
- `.env` absent from build context and Git.
- Container user is not root.
- Dependency audit and image scan in CI (future).
- HTTPS deployment sets `Secure` cookies.

### Current status

Category route tests cover unauthenticated access and per-user duplicate
checks. Broader auth/IDOR/security coverage remains a backlog item under the
[process](../PROCESS.md).

---

## 10. Traceability

| FSD 007 section | Implementation | Planned tests |
| --- | --- | --- |
| §2 Controls | `auth.ts`, validation, Prisma scoping, Dockerfile | unit + integration + ops |
| §3 Session design | `src/lib/auth.ts` | unit + integration |
| §4 Authorization | route handlers, dashboard layout, category scoping | integration |
| §5 Privacy | selected fields, no analytics | integration/review |
| §6 Threat notes | controls above | security tests |
| §7 Known gaps | documented backlog | tracked below |
| §8 Ops checklist | env/Docker/HTTPS | ops checklist |

## 11. Security roadmap

1. Add rate limiting and login lockout.
2. Add dummy-hash comparison for unknown emails.
3. Add security headers/CSP and HTTPS-only deployment guidance.
4. Add password reset and email verification.
5. Add session revocation (version/`jti` denylist).
6. Reduce registration email enumeration.
7. Add audit logging for financial mutations.
8. Add automated security regression tests and dependency scanning.
9. Remove public DB port and adopt a secret manager in production.

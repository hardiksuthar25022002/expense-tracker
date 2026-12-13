# FSD — Security & Privacy

## 1. Purpose and scope

Documents the security controls, session design, authorization model, threat
considerations, and known gaps for the current implementation.

| Field | Value |
| --- | --- |
| Feature | Security and privacy |
| Related | [Authentication](./001-authentication.md) · [Data Model](./006-data-model.md) · [FSD index](./README.md) |
| Design | [SDD 007 — Security Architecture](../sdd/007-security.md) |

---

## 2. Security controls

| Control | Implementation |
| --- | --- |
| Password storage | bcrypt, cost 12; plaintext never stored |
| Password comparison | bcrypt compare, generic failure message |
| Session transport | httpOnly cookie, `SameSite=Lax`, `Secure` in production |
| Session integrity | HS256 JWT signed with `JWT_SECRET` (≥32 chars) |
| Session lifetime | 7 days |
| Authorization | All reads/writes scoped to `userId` |
| Foreign resources | Return `404` rather than leaking existence |
| Input validation | Zod schemas on every write; server authoritative |
| SQL injection | Prisma parameterized queries |
| XSS | React escapes rendered text |
| Balance integrity | Prisma transactions + atomic increment/decrement |
| Secret handling | `.env` gitignored; `.env.example` placeholders only |
| Container | Runtime runs as non-root `nextjs` user |
| API output | Password hashes never returned |

---

## 3. Session design

| Property | Value |
| --- | --- |
| Cookie name | `session` |
| Format | JWT (HS256) |
| Subject | User ID (`sub`) |
| Expiry | 7 days |
| Cookie flags | `httpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production |
| Max-Age | 604,800 seconds |
| Storage | Stateless; no server session table |
| User lookup | Database lookup by `sub` on each request |

`JWT_SECRET` is validated when signing or verifying. A missing or short secret
throws an explicit error instead of issuing weak sessions.

### 3.1 Logout behavior

- Logout clears the cookie.
- There is no revocation list; a copied JWT remains valid until expiry.
- Changing `JWT_SECRET` invalidates all sessions immediately (operational
  trade-off).

---

## 4. Authorization model

- `getCurrentUser()` resolves the session and loads the user.
- Protected pages redirect to `/login` when no user exists.
- Each private API independently returns `401` when unauthenticated.
- Account queries use `{ id, userId }`; transaction queries use
  `{ id, userId }`; category queries use `{ userId }`.
- Creating a transaction verifies the account belongs to the user.
- Custom category uniqueness and duplicate checks are scoped to the user.
- Foreign or missing resources return `404`.
- There is no admin or cross-user access path.

---

## 5. Privacy

Collected data:

- Name, email, bcrypt password hash.
- Financial account names, types, currencies, balances.
- Transaction amounts, categories, notes, and dates.
- Custom category names defined by the user.

Data is stored only in the application's PostgreSQL database. There are no
third-party analytics, auth providers, or external sync services.

Operational privacy notes:

- Database credentials and `JWT_SECRET` live in environment variables.
- `.env` is excluded from Git and Docker build context.
- Logs may include error details but do not intentionally log passwords or
  tokens.

---

## 6. Threat notes

| Threat | Current mitigation | Residual risk |
| --- | --- | --- |
| Credential stuffing / brute force | bcrypt; generic errors | No rate limiting or lockout |
| Session theft via XSS | httpOnly cookie; React escaping | No CSP header configured |
| CSRF | `SameSite=Lax`; JSON APIs | No explicit CSRF tokens |
| IDOR (foreign records) | `userId` scoping; `404` responses | None known |
| SQL injection | Prisma parameterization | None known |
| Account enumeration | Generic login errors | Registration `409` reveals existing emails |
| Token replay after logout | Cookie cleared | Copied JWT valid until expiry |
| Privilege escalation | No roles/admin; ownership checks | None known |
| Balance tampering | Server-side validation and atomic updates | Direct DB access bypasses rules |

---

## 7. Known security gaps

- No rate limiting or account lockout.
- No email verification, password reset, or 2FA.
- No CSRF token; relies on SameSite.
- No explicit Content Security Policy or security headers.
- No server-side session revocation.
- Registration reveals email existence.
- No audit log for account/transaction changes.
- No automated security tests.

---

## 8. Operational security checklist

- [ ] `.env` is not committed or included in images.
- [ ] `JWT_SECRET` is random and at least 32 characters.
- [ ] Production runs behind HTTPS so the `Secure` cookie is sent.
- [ ] Database is not publicly exposed beyond the intended host port.
- [ ] Container runs as a non-root user.
- [ ] Demo credentials are changed/removed outside demos.
- [ ] Dependencies are audited before production deployment.

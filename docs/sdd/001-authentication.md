# SDD 001 — Authentication

## 1. Scope and references

Implements [FSD 001](../fsd/001-authentication.md), requirements
`FR-AUTH-01` … `FR-AUTH-06`.

| Concern | Decision |
| --- | --- |
| Strategy | Custom email/password auth |
| Password hashing | `bcryptjs`, cost 12 |
| Session | HS256 JWT in an httpOnly cookie (`jose`) |
| Session lifetime | 7 days |
| Server session store | None (stateless JWT) |
| User resolution | Database lookup by JWT subject per request |
| CSRF posture | `SameSite=Lax` + JSON APIs |

---

## 2. Components

| File | Responsibility |
| --- | --- |
| `src/lib/auth.ts` | Sign/verify JWT, set/clear cookie, resolve current user |
| `src/lib/validation.ts` | `registerSchema`, `loginSchema` |
| `src/lib/prisma.ts` | Prisma client singleton |
| `src/app/api/auth/register/route.ts` | Create user, hash password, issue session |
| `src/app/api/auth/login/route.ts` | Verify credentials, issue session |
| `src/app/api/auth/logout/route.ts` | Clear session cookie |
| `src/app/api/auth/me/route.ts` | Return current user |
| `src/app/login/page.tsx` | Login page, signed-in redirect |
| `src/app/register/page.tsx` | Registration page, signed-in redirect |
| `src/components/login-form.tsx` | Login form, fetch, error/pending UI |
| `src/components/register-form.tsx` | Registration form, confirmation check |
| `src/components/auth-shell.tsx` | Shared auth layout |
| `src/app/dashboard/layout.tsx` | Server-side auth guard |
| `src/app/page.tsx` | Root redirect based on session |

---

## 3. Session design

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as Route Handler
  participant DB as PostgreSQL
  B->>R: POST /api/auth/login
  R->>DB: findUnique(email)
  DB-->>R: user or null
  R->>R: bcrypt.compare
  R->>R: SignJWT({ sub: userId }, HS256, 7d)
  R-->>B: 200 { user } + Set-Cookie session
  B->>R: GET /dashboard (cookie)
  R->>R: jwtVerify
  R->>DB: findUnique(id = sub)
  DB-->>R: user
  R-->>B: dashboard HTML
```

### 3.1 Token and cookie

- Claims: `sub` = user ID, `iat`, `exp` (7 days).
- Algorithm: `HS256`; secret from `JWT_SECRET`.
- `getSecretKey()` throws if the secret is missing or shorter than 32 chars.
- Cookie:
  - Name `session`.
  - `httpOnly: true`
  - `sameSite: "lax"`
  - `path: "/"`
  - `secure: NODE_ENV === "production"`
  - `maxAge: 604800`
- Logout overwrites the cookie with `maxAge: 0` rather than using `delete`.

### 3.2 Current user resolution

`getCurrentUser()`:

1. Reads the session cookie.
2. Verifies the JWT with the HS256 algorithm.
3. Returns `null` on any verification failure.
4. Loads the user (`id`, `name`, `email`, `createdAt`) from PostgreSQL.
5. Is wrapped in React `cache()` so the layout and page share a lookup during a
   server render.

There is no session table and no token revocation list.

---

## 4. Route protection

| Surface | Mechanism |
| --- | --- |
| `/dashboard/**` | `dashboard/layout.tsx` redirects to `/login` without a user |
| `/login`, `/register` | Redirect to `/dashboard` when a user exists |
| `/` | Redirect based on user presence |
| Private APIs | Each handler returns `401` before touching data |

Next.js middleware/proxy is intentionally not used; guards live in server
components and route handlers.

---

## 5. API implementation

### 5.1 Register

1. Parse JSON; malformed body → `400`.
2. Validate with `registerSchema`; first issue → `400`.
3. Check email uniqueness with `findUnique`.
4. Hash with `bcrypt.hash(password, 12)`.
5. Create user; select public fields only.
6. `createSession(user.id)` sets the cookie.
7. Return `201 { user }`.
8. Duplicate race → Prisma `P2002` mapped to `409`.
9. Unexpected error → log + `500` generic message.

### 5.2 Login

1. Parse and validate (`loginSchema`).
2. `findUnique(email)` with password hash.
3. If user exists, `bcrypt.compare`; otherwise `false`.
4. Any failure → generic `401` “Invalid email or password.”
5. Issue session, return `200 { user: { id, name, email } }`.

Implementation note: the timing path differs when the user does not exist
(no bcrypt compare), so the generic message prevents message-based enumeration
but does not fully equalize timing. A dummy-hash comparison is a future
hardening step.

### 5.3 Logout

Clears the cookie and returns `{ ok: true }`; no authentication required.

### 5.4 Me

Returns the session user or `401`; never exposes the password hash.

---

## 6. Validation and errors

| Case | Status | Message |
| --- | --- | --- |
| Malformed JSON | 400 | “Invalid request body.” |
| Invalid name/email/password | 400 | First Zod issue |
| Duplicate email | 409 | “An account with this email already exists.” |
| Invalid credentials | 401 | “Invalid email or password.” |
| Database/signing failure | 500 | “Unable to … right now.” |
| Missing session | 401 | “Not authenticated.” |

Client behavior:

- `noValidate` forms so server rules are authoritative.
- Inline alert with `role="alert"`.
- Pending submit state with spinner; disabled while pending.
- Password visibility toggle.
- Network errors caught and surfaced.
- 401 from login/register handled through the returned error message.

---

## 7. Security considerations

- bcrypt cost 12; plaintext never persisted.
- httpOnly cookie prevents JS access.
- `Secure` in production; SameSite=Lax.
- JWT secret minimum length enforced at runtime.
- Generic login errors reduce account enumeration; registration still reveals
  existing emails.
- No rate limiting, lockout, password reset, email verification, 2FA, or session
  revocation.
- Changing `JWT_SECRET` invalidates all sessions.

---

## 8. Testing plan

### Unit

- `registerSchema` / `loginSchema`: boundaries, trimming, lowercasing, messages.
- JWT helpers: sign/verify round-trip, expired token, tampered token, short
  secret error.
- Cookie option matrix for production vs development.

### Integration (API + test database)

- Register success → user created, cookie set, hash not plaintext.
- Register duplicate → 409.
- Register invalid payloads → 400.
- Login success → 200 + cookie; wrong password/unknown email → 401.
- Logout → cookie cleared; `/me` → 401.
- `/me` with valid/tampered/expired token.
- Auth pages redirect signed-in users; dashboard redirects anonymous users.

### E2E (Playwright)

- Register → dashboard → logout → login → dashboard.
- Duplicate email shows inline error.

### Current status

Manual verification only. Automated tests are required for new work under the
[process](../PROCESS.md); backfill is tracked there.

---

## 9. Traceability

| Requirement | Implementation | Planned tests |
| --- | --- | --- |
| FR-AUTH-01 register | `register/route.ts`, `register-form.tsx`, `registerSchema` | integration + E2E |
| FR-AUTH-02 login | `login/route.ts`, `login-form.tsx`, `loginSchema` | integration + E2E |
| FR-AUTH-03 logout | `logout/route.ts`, `logout-button.tsx` | integration + E2E |
| FR-AUTH-04 session | `lib/auth.ts` | unit + integration |
| FR-AUTH-05 guards | `dashboard/layout.tsx`, auth pages, API handlers | integration + E2E |
| FR-AUTH-06 me | `me/route.ts` | integration |

## 10. Risks and future work

- Add dummy-hash comparison to equalize login timing.
- Add rate limiting / lockout.
- Add password reset and email verification.
- Consider a session version or `jti` denylist for revocation.
- Add security headers/CSP at the deployment layer.

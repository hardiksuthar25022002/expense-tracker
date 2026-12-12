# FSD — Authentication

## 1. Purpose and scope

Covers account creation, sign-in, sign-out, session handling, and protection of
private pages and APIs. Account and transaction behavior is documented
separately.

| Field | Value |
| --- | --- |
| Feature | Authentication |
| Requirements | FR-AUTH-01 … FR-AUTH-06 |
| Related | [Security](./007-security.md) · [Data Model](./006-data-model.md) · [FSD index](./README.md) |
| Design | [SDD 001 — Authentication](../sdd/001-authentication.md) |

---

## 2. Actors and access

| Actor | Capability |
| --- | --- |
| Anonymous visitor | Register, log in, access auth APIs and health |
| Authenticated user | Access dashboard and private APIs; sign out |
| Other users | No access to another user's session or data |

---

## 3. Functional requirements

### FR-AUTH-01 — Register

Users create an account with name, email, and password.

**Input fields**

| Field | Rules |
| --- | --- |
| Full name | Required, trimmed, 2–60 characters |
| Email | Required, trimmed, lowercased, valid format, max 254 characters |
| Password | Required, 8–72 characters |
| Confirm password | Must match password; client-side check only |

**Behavior**

- Password hashed with bcrypt, cost 12.
- Email stored lowercase; uniqueness enforced by the database.
- On success: user row created, session cookie issued, API returns `201` with
  public user fields, client redirects to `/dashboard`.
- Duplicate email: `409` “An account with this email already exists.”
- Invalid input: `400` with the first validation message.
- Unexpected failure: `500` with a generic message.

**Acceptance criteria**

- [x] Valid registration signs the user in immediately.
- [x] Email is stored lowercase and unique.
- [x] Password is never stored or returned in plain text.
- [x] Duplicate email and invalid fields produce readable errors.
- [x] Registering while signed in redirects to the dashboard.

### FR-AUTH-02 — Login

- Fields: email and password.
- Email trimmed and lowercased; password must be non-empty.
- Password compared with bcrypt against the stored hash.
- Invalid credentials return `401` “Invalid email or password.” — identical for
  unknown email and wrong password.
- Success returns `200` with `{ id, name, email }` and sets the session cookie.
- Client redirects to `/dashboard` and refreshes server data.

**Acceptance criteria**

- [x] Correct credentials start a session.
- [x] Wrong password and unknown email produce the same generic error.
- [x] Signed-in users visiting `/login` are redirected to `/dashboard`.

### FR-AUTH-03 — Logout

- `POST /api/auth/logout` clears the `session` cookie (`maxAge: 0`).
- Returns `{ "ok": true }`.
- Client redirects to `/login` and refreshes.

**Acceptance criteria**

- [x] After logout, `/api/auth/me` returns `401`.
- [x] `/dashboard` redirects to `/login`.

### FR-AUTH-04 — Session lifecycle

- Cookie name: `session`.
- Token: JWT, HS256, subject = user ID, issued-at, expiry 7 days.
- Flags: `httpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production,
  `Max-Age=604800`.
- `JWT_SECRET` must be at least 32 characters; signing fails fast otherwise.
- Invalid/expired/tampered tokens are treated as no session.
- The cookie is not readable by browser JavaScript.

**Acceptance criteria**

- [x] Session survives reloads and server restarts.
- [x] Tampered/expired tokens are rejected.
- [x] Missing `JWT_SECRET` produces an explicit server error.

### FR-AUTH-05 — Route protection

- Protected pages call `getCurrentUser()` server-side before rendering.
- Private API handlers return `401` before accessing data.
- Auth pages redirect signed-in users to the dashboard.

### FR-AUTH-06 — Current user API

- `GET /api/auth/me` returns
  `{ user: { id, name, email, createdAt } }` or `401`.
- Never returns the password hash.

---

## 4. User flows

### 4.1 Registration → dashboard

```mermaid
flowchart TD
  A["/register"] --> B["Submit name, email, password"]
  B --> C{"Valid and unique?"}
  C -- No --> D["Show error"] --> B
  C -- Yes --> E["bcrypt hash + create user"]
  E --> F["Set session cookie"]
  F --> G["/dashboard"]
```

### 4.2 Login / logout

```mermaid
flowchart LR
  A["/login"] --> B{"Credentials valid?"}
  B -- No --> A
  B -- Yes --> C["Set session cookie"] --> D["/dashboard"]
  D --> E["Sign out"] --> F["Clear cookie"] --> A
```

---

## 5. API reference

### `POST /api/auth/register`

Request:

```json
{
  "name": "Ada Lovelace",
  "email": "ada@example.com",
  "password": "correct-horse-battery"
}
```

`201 Created` + `Set-Cookie: session=...`

```json
{
  "user": {
    "id": "cmx...",
    "name": "Ada Lovelace",
    "email": "ada@example.com",
    "createdAt": "2026-12-12T12:00:00.000Z"
  }
}
```

Errors: `400`, `409`, `500`.

### `POST /api/auth/login`

```json
{ "email": "ada@example.com", "password": "correct-horse-battery" }
```

`200 OK`

```json
{ "user": { "id": "cmx...", "name": "Ada Lovelace", "email": "ada@example.com" } }
```

Errors: `400`, `401`, `500`.

### `POST /api/auth/logout`

`200 OK` → `{ "ok": true }`; clears the session cookie.

### `GET /api/auth/me`

`200 OK` → `{ "user": { "id", "name", "email", "createdAt" } }`.
`401` when unauthenticated.

---

## 6. Validation and errors

| Field | Rule | Result |
| --- | --- | --- |
| name | 2–60 chars after trim | `400` |
| email | valid format, ≤254, lowercased | `400` |
| password (register) | 8–72 chars | `400` |
| email duplicate | unique constraint | `409` |
| password (login) | non-empty | `400` |
| credentials | bcrypt match | `401` generic |

UI error handling:

- Inline alert box with `role="alert"`.
- Submit disabled while pending with spinner.
- Password show/hide toggle.
- Network failure message: “Unable to reach the server.”

---

## 7. Edge cases and limitations

- No password reset or change-password flow.
- No email verification.
- No 2FA.
- No rate limiting or account lockout.
- No server-side session store; logout clears the cookie but a copied JWT stays
  valid until expiry.
- Registration reveals whether an email exists (`409`).
- Confirmation-password matching is client-side only; the API accepts a single
  password field.

---

## 8. Acceptance checklist

- [ ] Register with valid data → dashboard with session cookie.
- [ ] Register duplicate email → `409`.
- [ ] Register short password or invalid email → `400`.
- [ ] Login valid → dashboard.
- [ ] Login invalid email/password → generic `401`.
- [ ] Anonymous `/dashboard` → redirect `/login`.
- [ ] Signed-in `/login` → redirect `/dashboard`.
- [ ] Logout → cookie cleared; `/api/auth/me` returns `401`.
- [ ] Tampered cookie → treated as signed out.
- [ ] `GET /api/auth/me` never exposes the password hash.

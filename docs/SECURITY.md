# Security

## Implemented controls

Password hashing with bcrypt; signed expiring JWT access tokens; hashed rotating refresh tokens with reuse detection; HttpOnly refresh cookies; session revocation; email verification and recovery; recent authentication for sensitive account linking; Google ID token and nonce validation; no automatic linking by matching email alone. New Gmail accounts can receive verified status from Google under the implemented checks.

Organization-scoped RBAC and resource filters, Zod validation, CSRF origin/header checks, Helmet, CORS and rate limits provide defense in depth. Audit events cover selected business actions, not every system event.

## Local versus production

Never commit `.env`, database dumps, private keys or actual credentials. Review `.env.example` and Git history before publishing. Rotate any exposed credentials. The production CORS/CSRF configuration currently fails closed; the browser API URL and database host are local. Configure trusted origins, HTTPS, secure cookies, database connectivity, SMTP, Google origins and proxy-aware rate limits before deployment. Do not expose Mailpit or PostgreSQL publicly.

## Remaining work

Independent security review, comprehensive tenant isolation tests, transactional authorization race review, distributed rate limiting, backup/restore drills, monitoring, full audit coverage and browser security tests. Dependency audit findings alone do not establish security. Use synthetic data in any public demo. Report vulnerabilities privately to the repository owner; do not post secrets in issues.

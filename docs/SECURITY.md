# Security Architecture

## Overview

Nero Business implements a defense-in-depth approach designed to demonstrate practical application security and software engineering principles.

The application is a portfolio demonstration and has not undergone independent security certification or comprehensive penetration testing.

## Authentication

Implemented controls include:

- Password hashing using bcrypt.
- Signed and expiring JWT access tokens.
- Hashed refresh tokens.
- Refresh token rotation and reuse detection.
- Session management and revocation.
- Email verification.
- Password recovery.
- Recent authentication for sensitive account operations.
- Google ID token and nonce validation.
- No automatic account linking based solely on matching email addresses.

## Session Security

Production refresh cookies use:

- HttpOnly.
- Secure.
- SameSite Strict.
- Restricted authentication path.

Access tokens and refresh tokens have separate responsibilities and expiration policies.

## Authorization and Multi-Tenancy

The authorization architecture includes:

- Role-based access control.
- Organization-scoped memberships.
- Permission-based resource access.
- Organization-scoped database queries.
- Relational integrity constraints.
- Privilege escalation protections.
- Active user and membership validation.

Local integration tests cover authorization and privilege management.

A production HTTP test confirmed that an authenticated user could access the product endpoint of an authorized organization while receiving HTTP 403 for two unauthorized organizations.

This test does not establish comprehensive isolation across every endpoint.

## HTTP Security

Express and Helmet provide security-oriented HTTP configuration, including:

- Content Security Policy.
- HTTP Strict Transport Security.
- Clickjacking protection.
- MIME type sniffing protection.
- Referrer Policy.
- Cross-Origin Resource Policy.
- Restricted CORS origins.
- Disabled Express identification.
- Request body size limits.

## CSRF Protection

State-changing requests are checked against:

1. An explicitly trusted request origin.
2. Cross-site browser request metadata.
3. The required X-Nero-CSRF header.

An unauthorized-origin request to the production authentication endpoint returned HTTP 403.

## Rate Limiting

| Operation | Limit | Window |
|---|---:|---|
| General API | 300 | 15 minutes |
| Registration | 5 | 60 minutes |
| Login | 10 unsuccessful requests | 15 minutes |
| Token refresh | 30 | 15 minutes |

Rate limit violations return HTTP 429.

The application uses in-memory rate limiting. Counters are not shared across application instances and may reset after server restarts.

A basic production proxy test returned the same rate-limit partition identifier for a normal request and a request containing an alternative X-Forwarded-For header.

## Secret Management

Sensitive configuration is supplied through environment variables.

Never commit:

- Environment files containing actual credentials.
- Database connection secrets.
- JWT signing secrets.
- Private keys.
- Email provider API keys.
- Database backups containing sensitive information.

Preliminary Git checks confirmed that local environment files were ignored and that selected secret patterns were not detected in the inspected history.

These checks are not a substitute for comprehensive secret scanning.

Rotate any exposed credentials immediately.

## Audit and Error Handling

The application records selected business audit events and uses centralized error handling.

Production error diagnostics are designed to avoid exposing raw request bodies, credentials and unrestricted error messages.

Audit coverage is not comprehensive.

## Remaining Security Work

- Independent security assessment.
- Comprehensive endpoint-level tenant isolation testing.
- Transactional authorization race-condition review.
- Distributed rate limiting.
- Automated browser security testing.
- Expanded audit coverage.
- Backup and restoration exercises.
- Security monitoring and incident response.
- Continuous dependency and secret scanning.

## Responsible Disclosure

Report suspected vulnerabilities privately to the repository owner.

Do not publish credentials, access tokens or sensitive user information in public issues.

Use fictional business data in the public demonstration.
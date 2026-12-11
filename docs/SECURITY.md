
# Nero Business — Security Architecture

## Security Principles

- Least privilege
- Defense in depth
- Secure defaults
- Tenant isolation
- Explicit authorization
- Transactional consistency
- Protection of sensitive credentials

## Authentication

Passwords are protected using bcrypt.

Access tokens use signed JWTs with expiration,
issuer and audience validation.

Refresh tokens are stored as cryptographic hashes
and rotated after successful use.

Detected refresh token reuse revokes the
associated session.

## Authorization

Role-Based Access Control is scoped to organizations.

Permissions are assigned through roles and memberships.

Business operations must validate organization
membership, permissions and resource ownership.

## Account Protection

- Email verification
- Account-level login protection
- Password recovery tokens
- Secure password changes
- Session revocation
- Recent authentication checks
- Context-bound Google challenges

## Data Protection

- Environment-based secret management
- Hashed passwords and sensitive tokens
- HTTP-only refresh token cookies
- CSRF protection
- Input validation
- Database transactions

## Production Security Requirements

The following items remain pending:

- Distributed rate limiting
- Production HTTPS configuration
- Production CORS and CSRF configuration
- Complete Google linking end-to-end tests
- Strong Google reauthentication verification
- Google email ownership review
- Atomic coordination of login protection
- Reliable email delivery and retry mechanisms
- Complete tenant isolation tests
- Database backup and recovery procedures
- Dependency compatibility review
- Security monitoring and audit logging
- Independent security assessment

## Security Status

Nero Business is currently a development project.

Existing security controls require further testing
and operational hardening before production deployment.

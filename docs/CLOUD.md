# Cloud Deployment

## Overview

Nero Business is deployed as a cloud-based software engineering portfolio demonstration.

**Live application:** https://nero-business.onrender.com

## Infrastructure

| Service | Responsibility |
|---|---|
| Render | Application hosting |
| Neon | PostgreSQL database |
| Brevo | Transactional email delivery |
| Google Identity Services | External authentication |
| GitHub | Source control and deployment integration |

The React frontend and Express REST API are served from the same HTTPS origin.

## Runtime

- Node.js 24.19.0
- PostgreSQL
- Prisma ORM 7
- Express
- React and Vite

## Render Configuration

### Build Command

```bash
npm ci --include=dev && npm run build:api && npm run build --workspace @nero-business/web
```

### Start Command

```bash
npm exec --workspace @nero-business/api -- prisma migrate deploy --config prisma7.config.ts && npm exec --workspace @nero-business/api -- node dist/database/seed.js && npm run start --workspace @nero-business/api
```

The startup process applies pending database migrations, initializes the permission catalog through idempotent upserts and starts the application server.

For larger production deployments, migrations and permission initialization should be managed through a dedicated release process.

## Environment Variables

| Variable | Purpose |
|---|---|
| NODE_ENV | Production environment |
| NODE_VERSION | Node.js runtime version |
| DATABASE_URL | PostgreSQL connection with TLS |
| JWT_ACCESS_SECRET | Secret containing 128 hexadecimal characters |
| GOOGLE_CLIENT_ID | Google authentication configuration |
| BREVO_API_KEY | Transactional email authorization |
| EMAIL_FROM_NAME | Sender display name |
| EMAIL_FROM_ADDRESS | Verified sender address |
| FRONTEND_URL | Exact authorized HTTPS origin |

Never commit actual credentials or environment files.

## Health Monitoring

Application health:

https://nero-business.onrender.com/api/v1/health

Database connectivity:

https://nero-business.onrender.com/api/v1/health/database

The database health endpoint executes a lightweight database connectivity query.

## Google Authentication

Configure the authorized JavaScript origin in Google Cloud:

```text
https://nero-business.onrender.com
```

The OAuth application has been published for external users.

## Email Delivery

Production email delivery uses the Brevo HTTPS API.

Local development retains Mailpit for email testing.

## Deployment Validation

The following checks were completed during the cloud demonstration:

- Application startup.
- Database migrations and permission initialization.
- PostgreSQL connectivity.
- Google authentication.
- Password recovery.
- Organization creation.
- Business module operations.
- Product endpoint tenant isolation.
- HTTP security headers.
- Unauthorized origin rejection.
- Basic proxy and rate-limit behavior.
- Basic endpoint response times.

## Infrastructure Limitations

The demonstration uses free-tier infrastructure, which may introduce cold starts, resource restrictions and service quotas.

Availability guarantees, disaster recovery, automated backups, distributed rate limiting and production-scale performance have not been independently validated.

Use synthetic business information only.
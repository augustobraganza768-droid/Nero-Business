# Cloud demo deployment

Use one Render web service (same origin for UI and API), Neon PostgreSQL, and Brevo HTTPS API. No production data.

Build: `npm ci --include=dev && npm run build:api && npm run build --workspace @nero-business/web`

Start: `npm exec --workspace @nero-business/api -- prisma migrate deploy --config prisma7.config.ts && npm run start --workspace @nero-business/api`

Health: `/api/v1/health`

Set NODE_ENV=production, DATABASE_URL (Neon TLS URL), JWT_ACCESS_SECRET (128 hex characters), GOOGLE_CLIENT_ID, BREVO_API_KEY, EMAIL_FROM_NAME, EMAIL_FROM_ADDRESS (verified sender), FRONTEND_URL (exact HTTPS origin, no trailing slash). Use Node 24. Configure Google authorized JavaScript origin to the same URL. Never commit secrets.

Local development retains Docker and Mailpit. Validate builds and all integration suites locally before deployment. Validate proxy IP handling, CSP, Google login, email delivery, tenant isolation and session cookies online before sharing. Free service limits and sender eligibility must be confirmed.

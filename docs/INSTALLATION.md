# Local installation (Windows PowerShell)

Requirements: Node.js 24+, npm, Git, Docker Desktop with Compose, Google OAuth web client ID (authorized origin http://localhost:5173).

From repository root run `npm ci`. Create a private root `.env` using the following keys. Replace placeholders; do not commit this file.

```dotenv
NODE_ENV=development
APP_NAME=NeroBusiness
PORT=3000
POSTGRES_USER=nero_admin
POSTGRES_PASSWORD=REPLACE_WITH_LOCAL_PASSWORD
POSTGRES_DB=nero_business
POSTGRES_PORT=5432
JWT_ACCESS_SECRET=REPLACE_WITH_128_HEX_CHARACTERS
JWT_ACCESS_EXPIRES_IN=15m
JWT_ISSUER=nero-business
JWT_AUDIENCE=nero-business-api
REFRESH_TOKEN_EXPIRES_DAYS=7
BCRYPT_ROUNDS=12
GOOGLE_CLIENT_ID=REPLACE_WITH_GOOGLE_CLIENT_ID
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
EMAIL_FROM_NAME=Nero Business
EMAIL_FROM_ADDRESS=no-reply@nero-business.test
FRONTEND_URL=http://localhost:5173
```

Generate a JWT secret locally with `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`. Keep the output private. Create `apps/api/.env` with `DATABASE_URL=postgresql://nero_admin:URL_ENCODED_PASSWORD@127.0.0.1:5432/nero_business?schema=public`, replacing the password with the URL-encoded matching value.

```powershell
docker compose up -d
npm exec --workspace @nero-business/api -- prisma migrate deploy --config prisma7.config.ts
npm run db:generate
npm exec --workspace @nero-business/api -- tsx src/database/seed.ts
```

Run `npm run dev:api` and `npm run dev --workspace @nero-business/web` in separate terminals. Browser: http://localhost:5173. Mailpit: http://localhost:8025. API health: http://localhost:3000/api/v1/health.

For a fresh local database only, apply migrations as above; never reset an existing database to resolve a migration error without a verified backup. Stop servers with Ctrl+C. `docker compose down` stops containers without deleting named volumes. Do not add `-v` unless intentionally deleting local data.

Public deployment requires separate configuration and security review; these are local instructions only.

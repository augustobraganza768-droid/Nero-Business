# REST API reference

Base URL in development: `http://localhost:3000/api/v1`. This is a route inventory, not a complete OpenAPI contract. Request schemas are defined by Zod in the corresponding route/controller files.

Successful JSON responses use `success`, `message`, `data`, `timestamp`; errors use `success: false`, `error.code`, `error.message`, optional details and timestamp. Some operations return 204 or file downloads. Protected requests use `Authorization: Bearer <access-token>`. Unsafe browser requests require trusted Origin and `X-Nero-CSRF: 1`; refresh uses a cookie. Organization routes require verified email and applicable permissions.

## Health and authentication

| Method | Path |
|---|---|
| GET | /health, /health/database |
| POST | /auth/register, /auth/login, /auth/refresh |
| POST | /auth/google/challenge, /auth/google/login |
| POST | /auth/verify-email, /auth/resend-verification |
| POST | /auth/forgot-password, /auth/reset-password |
| POST | /auth/change-password, /auth/reauthenticate |
| POST | /auth/google/link/challenge, /auth/google/link |
| POST | /auth/logout, /auth/logout-all |
| GET | /auth/me, /auth/sessions |
| DELETE | /auth/sessions/:id |

## Organizations

`GET /organizations` lists memberships; `POST /organizations` creates an organization. `GET` and `PATCH /organizations/:organizationId` read/update its profile. The following paths are relative to `/organizations/:organizationId`.

| Methods | Path |
|---|---|
| GET, POST | /customers, /suppliers |
| GET, PATCH, DELETE | /customers/:id, /suppliers/:id |
| GET, POST | /products |
| PATCH | /products/:id |
| POST | /products/:id/adjustments |
| GET | /products/:id/movements |
| GET, POST | /sales, /finance |
| GET | /finance/balance |
| GET, POST | /employees |
| PATCH | /employees/:id |
| POST | /employees/:id/deactivate |
| GET | /audit |
| GET, POST | /notifications |
| POST | /notifications/:id/read |
| GET, PATCH | /settings |
| GET | /reports, /reports/export?format=csv (or pdf) |
| GET | /intelligence |

The intelligence response includes `projections`, `history`, `lowStock`, `lowStockCount`, `threshold`, `balances`, `periodStart`, and `asOf`. Stock threshold is five. Forecasts are empty for currencies with fewer than five recent entries. Reports export summary metrics rather than a full ledger.

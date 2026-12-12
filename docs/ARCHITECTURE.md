# Architecture

## System context

```mermaid
flowchart LR
  U[Browser / React] -->|REST JSON| A[Express API]
  U --> G[Google Identity Services]
  A -->|Prisma / pg| D[(PostgreSQL)]
  A -->|SMTP| M[Mailpit in development]
  A -->|ID token verification| G
```

The npm workspace contains `apps/web` and `apps/api`. The backend is a modular monolith: authentication, organizations, customers, suppliers, inventory, sales, finance, enterprise, reports and intelligence. Prisma migrations version the shared relational schema. Zod validates input; middleware enforces authentication and permission checks.

## Design decisions

- Shared database with organization identifiers and scoped queries, rather than one database per customer. Composite membership/role relationships constrain cross-organization assignment. Database RLS is not claimed.
- Role and permission catalog seeded before organization creation; organization owners receive system roles. A complete custom-role administration UI is not claimed.
- Inventory and sales operations use transactional database writes. Financial entries are separate from sales; no automatic accounting reconciliation is promised.
- Currency totals remain separate. The intelligence endpoint requires intelligence, inventory, sales and finance read permissions.
- Financial forecasts extrapolate totals from the previous 30 complete UTC days to 30/60/90 days, only when at least five entries exist for that currency. This is a simple statistical estimate using JavaScript numbers, not a trained model. No seasonality or uncertainty interval is modeled.
- Local development uses PostgreSQL and Mailpit in Docker; the API and web app run on the host.

## Tradeoffs

A modular monolith minimizes deployment complexity. Tenant isolation depends on correct application authorization and database constraints. Local host URLs, single-process rate limits and synchronous email delivery need review before public deployment.

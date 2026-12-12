# NERO BUSINESS

**Enterprise Portfolio Edition · 1.0 release candidate**

Multi-tenant business management application by Julio Augusto Braganza. Built as a software engineering portfolio project, combining business operations, security-oriented authentication and executive analytics.

## Capabilities

- Organization-scoped customers, suppliers, products, inventory movements and sales.
- Financial entries and balances in ARS and USD, without automatic currency conversion.
- Employee records, summary PDF/CSV exports, notifications, settings and selected audit events.
- Email/password and Google sign-in, email verification, session management and role-based authorization.
- Nero Intelligence: stock alerts, negative balances, sales history, rule-based assistant and linear financial projections.
- Responsive React interface with partial Spanish/English localization.

## Technology

React, TypeScript, Vite, Tailwind CSS, Node.js 24+, Express, PostgreSQL 17, Prisma 7, Zod, JOSE, bcrypt, Docker Compose and Mailpit.

## Quick start

Follow [Installation](docs/INSTALLATION.md) to configure local credentials, start Docker, apply migrations and seed permissions. Then run `npm run dev:api` and `npm run dev --workspace @nero-business/web` in separate terminals. Open http://localhost:5173.

## Engineering documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Security](docs/SECURITY.md)
- [REST API](docs/API.md)
- [Testing](docs/TESTING.md)
- [Changelog](CHANGELOG.md)
- [Roadmap](docs/ROADMAP.md)

## Release status

Local portfolio demonstration; not production-ready. Earlier local runs reported 34 integration suites passing and zero known npm audit findings. These results are not independent certification. Quantum Intelligence visual redesign and deployment are pending. No public demo URL or license is asserted here.

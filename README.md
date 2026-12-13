# NERO BUSINESS

### Enterprise Management Platform â€” Obsidian Edition

![Version](https://img.shields.io/badge/Version-1.0.1-silver)
![Status](https://img.shields.io/badge/Status-Live_Demo-success)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6)
![React](https://img.shields.io/badge/React-61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-339933)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1)
![Integration Suites](https://img.shields.io/badge/Integration_Suites-34_Passed-success)

**Designed and developed by Julio Augusto Braganza.**

Nero Business is a full-stack, multi-tenant enterprise management platform developed as a software engineering portfolio project.

It combines business administration, commercial operations, financial management, role-based authorization and executive intelligence within a unified digital workspace.

## Live Demonstration

**[Launch Nero Business](https://nero-business.onrender.com)**

The application is deployed in the cloud and supports account registration, Google authentication and independent business organizations.

The demonstration uses free-tier cloud infrastructure. Initial requests may experience cold-start delays.

## Business Modules

| Module | Capabilities |
|---|---|
| Executive Dashboard | Business metrics and financial overview |
| Customers | Customer relationship management |
| Suppliers | Supplier administration |
| Products | Product catalog, pricing and costs |
| Inventory | Stock movements and inventory control |
| Sales | Sales registration and automatic stock deduction |
| Finance | Income, expenses and balances |
| Employees | Employee administration |
| Reports | PDF and CSV summary exports |
| Notifications | Notification creation and read status |
| Audit | Selected business activity records |
| Settings | Organization preferences |
| Nero Intelligence | Business alerts, analytics and projections |

## Nero Intelligence

An integrated business intelligence module designed to support operational decision-making.

- Low-stock detection.
- Negative financial balance alerts.
- Historical sales analysis.
- Rule-based business assistant.
- Financial projections for 30, 60 and 90 days.
- Independent ARS and USD analysis.

Financial projections use historical data and linear estimation. They are not validated forecasts or generative AI predictions.

## Software Architecture

Nero Business follows a modular monolith architecture with a multi-tenant relational database.

```text
React + TypeScript Frontend
            |
        HTTPS / REST
            |
      Express REST API
            |
 Authentication / Authorization
            |
      Business Modules
            |
       Prisma ORM
            |
       PostgreSQL
```

Architectural principles:

- Separation of responsibilities.
- Modular business domains.
- Organization-scoped data access.
- Role-based access control.
- Relational data integrity.
- Centralized error handling.
- Request validation.
- Maintainability and extensibility.

## Technology Stack

### Frontend

- React
- TypeScript
- Vite
- CSS
- Responsive interface design

### Backend

- Node.js 24+
- Express
- TypeScript
- REST API
- Zod
- JOSE
- bcrypt

### Database

- PostgreSQL
- Prisma ORM
- Version-controlled database migrations
- Relational constraints

### Infrastructure

- Docker Compose
- Render
- Neon
- Brevo
- Mailpit
- Git and GitHub

## Authentication and Security

Security-oriented features include:

- Email and password authentication.
- Google Identity authentication.
- Email verification.
- Password recovery.
- JWT access tokens.
- Refresh token rotation.
- Session management and revocation.
- Secure HTTP-only refresh cookies in production.
- Role-based authorization.
- Organization-level data isolation.
- CSRF protection.
- Restricted CORS configuration.
- Content Security Policy.
- HTTP security headers.
- API rate limiting.
- Login abuse protection.
- Environment-based secret management.

These mechanisms provide a security-oriented foundation but do not constitute an independent security certification.

## Testing and Quality Assurance

The project includes 34 integration test suites covering authentication, authorization, session management, business operations and executive intelligence.

### Validation Results

| Validation | Result |
|---|---|
| Local integration suites | 34/34 passed |
| TypeScript compilation | Passed |
| Backend build | Passed |
| Frontend build | Passed |
| npm dependency audit | Zero findings at time of testing |
| Cloud database connectivity | Passed |
| Google authentication | Passed |
| Password recovery | Passed |
| Product endpoint tenant isolation | Passed |
| Unauthorized origin rejection | HTTP 403 |
| Production security headers | Verified |
| Basic proxy behavior | Verified |

### Cloud Performance

Five sequential requests were measured for each health endpoint.

| Endpoint | Average response |
|---|---:|
| API health | 244.59 ms |
| Database health | 249.03 ms |

These measurements represent basic end-to-end response times from a single client. They are not load tests, scalability benchmarks or isolated database query measurements.

## Cloud Infrastructure

```text
                  Internet
                     |
               HTTPS / TLS
                     |
                   Render
              React + Express
               /           \
            Neon           Brevo
         PostgreSQL    Email Delivery
```

Google Identity Services provides external authentication.

The frontend and backend are served from the same HTTPS origin.

## Local Development

### Requirements

- Node.js 24 or later
- npm
- Git
- Docker and Docker Compose

Clone the repository:

```bash
git clone https://github.com/augustobraganza768-droid/Nero-Business.git
cd Nero-Business
npm ci
```

Follow the [Installation Guide](docs/INSTALLATION.md) to configure environment variables, initialize PostgreSQL, apply database migrations and seed permissions.

Start the backend:

```bash
npm run dev:api
```

Start the frontend in a separate terminal:

```bash
npm run dev --workspace @nero-business/web
```

Open:

http://localhost:5173

## Engineering Documentation

| Document | Description |
|---|---|
| [Architecture](docs/ARCHITECTURE.md) | System design and architectural decisions |
| [Installation](docs/INSTALLATION.md) | Local development setup |
| [Security](docs/SECURITY.md) | Authentication and security mechanisms |
| [REST API](docs/API.md) | API endpoints and operations |
| [Testing](docs/TESTING.md) | Integration testing strategy |
| [Cloud Deployment](docs/CLOUD.md) | Cloud infrastructure configuration |
| [Changelog](CHANGELOG.md) | Release history |
| [Roadmap](docs/ROADMAP.md) | Future development |

## Current Limitations

Nero Business is a deployed portfolio demonstration, not a certified production-ready enterprise system.

Current limitations include:

- Free-tier infrastructure and potential cold starts.
- In-memory API rate limiting.
- Partial Spanish and English localization.
- Rule-based intelligence and non-validated financial projections.
- Limited performance benchmarking.
- No independent penetration testing or comprehensive security audit.

Use fictional business information when exploring the public demonstration.

## Future Development

- Distributed rate limiting.
- Automated CI/CD pipelines.
- Expanded end-to-end browser testing.
- Advanced observability and monitoring.
- Enhanced internationalization.
- Additional financial and commercial workflows.
- Scalability and load testing.

## About the Developer

**Julio Augusto Braganza**

Full-Stack Developer | Software Engineering Portfolio

Focused on software architecture, backend engineering, frontend development, relational databases, application security and maintainable software systems.

- [GitHub](https://github.com/augustobraganza768-droid)
- [Professional Portfolio â€” Nero Project](https://nero-project-jet.vercel.app)

---

**NERO BUSINESS â€” ENGINEERED FOR BUSINESS**

Nero Project Â· Enterprise Software Engineering Portfolio Â· 2026
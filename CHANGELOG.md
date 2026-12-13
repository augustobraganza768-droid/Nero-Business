# Changelog

All notable changes to Nero Business are documented in this file.

## [1.0.1] - 2026-12-12

### Cloud Edition

#### Cloud Infrastructure

- Cloud deployment through Render.
- Managed PostgreSQL database through Neon.
- Production email delivery through Brevo.
- Automated database migrations and permission initialization at startup.
- Unified frontend and backend deployment.
- API and database health endpoints.

#### Authentication and Security

- Google authentication configured for the public application.
- Password recovery through transactional email.
- Production security headers and content security policy.
- Origin validation and CSRF protection.
- API rate limiting.
- Secure refresh token cookies.
- Improved production error diagnostics.
- Secret scanning with Gitleaks.

#### Quality Assurance

- 34 integration suites previously passed in the local environment.
- Manual cloud functional validation.
- Cross-tenant isolation verified for the products API endpoint.
- API and database health response-time measurements.
- Git history and staged-change secret scanning.

#### Documentation

- Updated professional README.
- Cloud deployment guide.
- Security documentation.
- Testing and validation guide.
- Installation instructions.

#### Known Limitations

- Free-tier infrastructure may experience cold starts.
- Financial projections are rule-based estimates.
- Localization is partial.
- Comprehensive penetration testing and load testing remain future work.

## [1.0.0] - 2026-12-12

### Obsidian Command Center and Quantum Identity

#### Core Platform

- Multi-tenant organization management.
- Role-based access control.
- Authentication and session management.
- Customer and supplier management.
- Product catalog and inventory management.
- Sales and financial operations.
- Employee management.
- Notifications and selected audit events.
- PDF and CSV summary reports.
- Organization settings.

#### Nero Intelligence

- Rule-based business assistant.
- Financial summaries.
- Inventory alerts.
- Sales history.
- Linear financial projections.

#### User Experience

- Obsidian Command Center visual identity.
- Quantum Identity interface.
- Metallic silver and moss-green accents.
- Animated backgrounds.
- Responsive dashboard and module navigation.
- Reduced-motion support.
- Partial Spanish and English localization.
- ARS and USD currency support.

#### Engineering

- Modular monolith architecture.
- React and TypeScript frontend.
- Node.js and Express REST API.
- PostgreSQL and Prisma ORM.
- Docker-based local infrastructure.
- Integration testing.
- Technical documentation.

---

Developed by Julio Augusto Braganza.
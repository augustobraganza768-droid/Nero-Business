
# NERO BUSINESS

### Enterprise Management System

![Status](https://img.shields.io/badge/Status-In_Development-53664A)
![Version](https://img.shields.io/badge/Version-1.0.0-53664A)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6)
![Node.js](https://img.shields.io/badge/Node.js-339933)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1)
![Prisma](https://img.shields.io/badge/Prisma-2D3748)
![Docker](https://img.shields.io/badge/Docker-2496ED)

## Overview

Nero Business is a modular, multi-tenant enterprise
management platform designed to centralize business
operations, financial information, commercial processes,
and organizational administration.

Developed as a professional software engineering project,
Nero Business prioritizes security, maintainability,
scalability, and software quality.

## Architecture

- Modular monolith
- Multi-tenant architecture
- REST API
- Role-Based Access Control (RBAC)
- Relational database
- Transactional business operations
- Modular separation of responsibilities

## Technology Stack

### Backend

- Node.js
- TypeScript
- Express
- PostgreSQL
- Prisma ORM
- Zod
- JOSE
- bcryptjs
- Nodemailer
- Google Identity Services

### Infrastructure

- Docker
- Docker Compose
- Mailpit
- Git
- npm Workspaces

### Planned Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- Motion
- Recharts
- i18next

## Core Foundation

### Authentication and Security

- User registration
- Email verification
- Password authentication
- Google authentication
- JWT access tokens
- Refresh token rotation
- Refresh token reuse detection
- Session management
- Remote session revocation
- Password recovery
- Secure password changes
- Brute-force protection
- Recent authentication protection
- Google account linking
- CSRF protection
- Rate limiting
- Transactional session consistency

Google account linking requires additional end-to-end
validation before production use.

### Authorization

- Organizations
- Memberships
- Customizable roles
- Permission catalog
- Role assignment
- Privilege escalation protection
- Organization-scoped authorization

## Planned Business Modules

- Executive Dashboard
- Customer Relationship Management
- Products and Inventory
- Sales and Orders
- Financial Management
- Employee Management
- Supplier Management
- Reports and Analytics
- Notifications
- Audit Management
- Business Intelligence
- Organization Settings

## Project Structure

    nero-business/
    ├── apps/
    │   ├── api/
    │   └── web/
    ├── packages/
    ├── infra/
    ├── docs/
    ├── compose.yaml
    ├── package.json
    ├── .env.example
    └── README.md

## Local Development

### Requirements

- Node.js 24+
- npm
- Docker Desktop
- Git

### Install Dependencies

    npm ci

### Environment Configuration

Create a root .env file using .env.example.

Configure the database credentials, JWT secret,
Google client ID, and email settings.

Create apps/api/.env with a valid DATABASE_URL
matching the PostgreSQL configuration.

Never commit real environment credentials.

### Start Infrastructure

    npm run docker:up

### Apply Database Migrations

    npm exec --workspace @nero-business/api -- prisma migrate dev --config prisma7.config.ts

### Generate Prisma Client

    npm run db:generate

### Seed Permission Catalog

    npm exec --workspace @nero-business/api -- tsx src/database/seed.ts

### Start Backend

    npm run dev:api

### Local Services

- API: http://127.0.0.1:3000
- API Health: http://127.0.0.1:3000/api/v1/health
- Database Health: http://127.0.0.1:3000/api/v1/health/database
- Mailpit: http://localhost:8025

## Development Commands

    npm run dev:api
    npm run build:api
    npm run typecheck:api
    npm run db:generate
    npm run db:validate
    npm run db:status
    npm run docker:up
    npm run docker:down
    npm run docker:status

## Development Roadmap

- 1.0 — Core Foundation
- 1.1 — Business Operations
- 1.2 — Commercial Engine
- 1.3 — Financial Engine
- 1.4 — Workforce Management
- 1.5 — Enterprise Control
- 1.6 — Business Intelligence
- 2.0 — Enterprise Release

## Project Status

Currently under active development.

The authentication and authorization foundation is
being consolidated before implementing the business
modules and frontend application.

This project is not yet production-ready.

## Author

Julio Augusto Braganza

Nero Project — Software Development

GitHub:
https://github.com/augustobraganza768-droid

Portfolio:
https://nero-project-jet.vercel.app

---

NERO BUSINESS — Engineering for Business.

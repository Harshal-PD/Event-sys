# Event Ticket Booking System

A full-stack Event Ticket Booking System built with strict Test-Driven Development (TDD), layered SOLID architecture, and modern TypeScript tooling.

## Tech Stack

- **Backend**: Node.js, TypeScript, Express, Zod, bcrypt, JSON Web Tokens (JWT)
- **Database**: PostgreSQL hosted on Supabase, accessed via Prisma ORM (Supabase is used strictly as the database; authentication is custom JWT + bcrypt)
- **Frontend**: React, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, React Hook Form + Zod, Axios
- **Testing**: Vitest, Supertest (backend against a dedicated test database), React Testing Library (frontend)
- **Code Quality**: ESLint (flat config), Prettier, strict TypeScript

## Monorepo Structure

```text
.
├── backend/
│   ├── prisma/          # Prisma schema, migrations, and seed scripts
│   ├── src/
│   │   ├── config/      # Environment validation and Prisma client setup
│   │   ├── routes/      # Express route definitions
│   │   ├── controllers/ # HTTP request/response mapping
│   │   ├── services/    # Business rules and transaction orchestration
│   │   └── repositories/# Database persistence via Prisma
│   └── tests/           # Unit and Supertest integration tests
├── frontend/
│   └── src/             # React SPA source and Vitest + RTL tests
├── eslint.config.mjs
├── tsconfig.base.json
└── package.json
```

## Getting Started

### Prerequisites

- Node.js `>= 22.12.0`
- npm `>= 10.0.0`
- Two PostgreSQL databases on Supabase (or a Supabase project for dev and a separate PostgreSQL/Supabase database for tests)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the environment templates and fill in your credentials:

```bash
cp backend/.env.example backend/.env
cp backend/.env.test.example backend/.env.test
cp frontend/.env.example frontend/.env
```

#### Supabase + Prisma Connection URLs

Supabase exposes two PostgreSQL connection strings, and Prisma uses both:

- **`DATABASE_URL`** (Transaction Pooler, port `6543`, with `?pgbouncer=true`): used at runtime by `PrismaClient` for pooled application queries.
- **`DIRECT_URL`** (Direct connection, port `5432`): used by Prisma CLI (`prisma migrate`) because schema migrations require a direct connection without transaction pooling.

> Always point `backend/.env.test` to a **separate test database** so automated tests never touch development data.

#### Optional Local PostgreSQL via Docker Compose (For Evaluators)

Because the application uses Supabase strictly as standard PostgreSQL via Prisma, evaluators can also run both development and test databases locally without provisioning a Supabase account:

```bash
docker compose up -d
```

This starts PostgreSQL 16 with two isolated databases (`events_dev` and `events_test`). Uncomment the local `DATABASE_URL` / `DIRECT_URL` lines in `backend/.env` and `backend/.env.test`.

### 3. Run Migrations, Generate Prisma Client, and Seed the Admin User

```bash
npm run prisma:generate --workspace=backend
npm run prisma:migrate:deploy --workspace=backend
npm run db:seed --workspace=backend
```

To prepare your separate test database before running integration tests, apply migrations using `backend/.env.test` credentials (with `DATABASE_URL` and `DIRECT_URL` pointing to the test database).

## Available Scripts

Run from the repository root:

| Script                  | Description                                        |
| ----------------------- | -------------------------------------------------- |
| `npm run dev:backend`   | Start the Express backend in watch mode            |
| `npm run dev:frontend`  | Start the Vite React frontend dev server           |
| `npm run test`          | Run backend and frontend Vitest suites             |
| `npm run test:backend`  | Run backend tests only                             |
| `npm run test:frontend` | Run frontend tests only                            |
| `npm run typecheck`     | Run TypeScript type checking across all workspaces |
| `npm run lint`          | Run ESLint across the monorepo                     |
| `npm run format:check`  | Check Prettier formatting                          |
| `npm run build`         | Build backend and frontend workspaces              |

## API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`
- **Events (JWT required)**:
  - `POST /api/events` (Admin)
  - `GET /api/events`
  - `GET /api/events/search`
  - `PUT /api/events/:id` (Admin)
  - `DELETE /api/events/:id` (Admin)
- **Bookings (JWT required)**:
  - `POST /api/events/:id/book`
  - `POST /api/events/:id/add-seats` (Admin)
  - `GET /api/bookings/me`
  - `POST /api/bookings/:id/cancel`

### Running Both Servers Locally

```bash
# Terminal 1 — Express API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — React Vite SPA (http://localhost:5173)
npm run dev:frontend
```

## Development Workflow

- Strict **Red-Green-Refactor** TDD for backend and frontend behavior.
- Conventional commits (`test:`, `feat:`, `refactor:`, `fix:`, `docs:`, `chore:`) with transparent AI co-authorship trailers.

## My AI Usage

### AI Tools Used

- _Document the AI assistant(s) used here (e.g., Antigravity / Gemini)._

### How I Used AI

- **Phase 1 (Project Setup)**: _To be filled in after completing Phase 1 — e.g., monorepo scaffolding, ESLint/Prettier/TypeScript setup, Supabase pooled/direct Prisma setup, and TDD config tests._

### Reflection

- _Reflect on how AI affected your design decisions, velocity, test discipline, and where you manually reviewed or adjusted generated output._

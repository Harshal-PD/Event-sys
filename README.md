# Event Ticket Booking System (StagePass)

A full-stack Event Ticket Booking System built with strict **Red-Green-Refactor** Test-Driven Development (TDD), layered SOLID architecture, transactional PostgreSQL concurrency controls, and modern TypeScript tooling.

## Tech Stack

- **Backend**: Node.js 22, TypeScript, Express 5, Zod, `bcrypt`, `jsonwebtoken` (JWT)
- **Database**: PostgreSQL hosted on Supabase, accessed via Prisma ORM (`url` pooled + `directUrl` migrations). Supabase is used **strictly as the database**—authentication is custom JWT + `bcrypt`.
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, Axios
- **Testing**: Vitest, Supertest (unit, HTTP, and separate PostgreSQL test-DB integration/concurrency tests), React Testing Library
- **Code Quality**: ESLint 10 (flat config), Prettier, strict TypeScript

## Architecture Highlights

- **Layered SOLID Backend (`routes → controllers → services → repositories`)**:
  - Services depend on repository, password, and token interfaces (`IUserRepository`, `IEventRepository`, `IBookingRepository`, `IPasswordService`, `ITokenService`) injected via constructors (`createApp` / `createWiredApp`).
- **Concurrency & Data Integrity**:
  - Booking runs inside `prisma.$transaction` with an atomic `UPDATE "events" SET "seats_available" = "seats_available" - $1 WHERE "id" = $2::uuid AND "seats_available" >= $1 AND "starts_at" > $3` to prevent overselling under concurrent requests.
  - Cancellation atomically transitions `status` from `confirmed` to `cancelled` before returning seats so concurrent cancel requests can never double-refund seats.
  - `total_price` is computed and persisted as a `DECIMAL(12, 2)` snapshot at booking time (`ticket_price * tickets`) so subsequent price edits never mutate existing bookings.
  - PostgreSQL `CHECK` constraints enforce `seats_available >= 0`, `ticket_price >= 0`, `tickets >= 1`, `total_price >= 0`, and `cancelled_at` consistency with `status`.
- **Custom Auth & RBAC**:
  - Public registration (`POST /api/auth/register`) strips unknown body keys and always assigns `role: "user"`.
  - Admin accounts (`role: "admin"`) are provisioned solely via the idempotent seed script (`npm run db:seed --workspace=backend`).
- **Consistent Error Contract**:
  - Every API error returns `{ "error": { "code": "...", "message": "..." } }` with appropriate HTTP status codes (`400`, `401`, `403`, `404`, `409`, `500`).

## Monorepo Structure

```text
.
├── backend/
│   ├── prisma/
│   │   ├── migrations/        # Committed SQL migrations + CHECK constraints
│   │   ├── schema.prisma      # User, Event, Booking models + Role/BookingStatus enums
│   │   └── seed.ts            # Idempotent admin seed CLI entrypoint
│   ├── src/
│   │   ├── config/            # Zod env validation & Prisma client/health helper
│   │   ├── constants/         # HTTP status & machine-readable error codes
│   │   ├── controllers/       # Express HTTP request/response mappers
│   │   ├── errors/            # AppError & centralized domain error factories
│   │   ├── middlewares/       # JWT auth, RBAC, Zod validation, global error handler
│   │   ├── repositories/      # Interfaces + Prisma implementations
│   │   ├── routes/            # /api/auth, /api/events, /api/bookings routers
│   │   ├── services/          # Business rules, bcrypt, JWT token services
│   │   ├── validators/        # Zod request/query/param schemas
│   │   ├── app.ts             # DI-based Express app factory
│   │   ├── createWiredApp.ts  # Prisma composition root shared by server & DB tests
│   │   └── server.ts          # Runtime startup & graceful shutdown
│   └── tests/                 # Unit, Supertest HTTP, and PostgreSQL integration tests
├── frontend/
│   └── src/
│       ├── api/               # Axios JWT client + auth/events/bookings modules
│       ├── components/        # Layout, ProtectedRoute, EventCard, modals, search bar
│       ├── context/           # Persisted AuthProvider & useAuth hook
│       ├── pages/             # Login, Register, EventsDashboard, MyBookings, AdminEvents
│       ├── validators/        # React Hook Form + Zod schemas
│       └── test/              # Vitest + React Testing Library suites
├── docker-compose.yml         # Optional local Postgres 16 (events_dev + events_test)
├── eslint.config.mjs
├── tsconfig.base.json
└── package.json
```

## Getting Started

### Prerequisites

- Node.js `>= 22.12.0`
- npm `>= 10.0.0`
- Two PostgreSQL databases on Supabase (development + separate test database), **or** Docker Desktop for the optional local PostgreSQL evaluator setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy the environment templates:

```bash
cp backend/.env.example backend/.env
cp backend/.env.test.example backend/.env.test
cp frontend/.env.example frontend/.env
```

#### Option A: Supabase PostgreSQL (Primary Cloud Database)

Supabase provides two PostgreSQL connection strings, and Prisma uses both:

- **`DATABASE_URL`** (Transaction Pooler, port `6543`, with `?pgbouncer=true`): used at runtime by `PrismaClient` for pooled application queries.
- **`DIRECT_URL`** (Direct connection, port `5432`): used by Prisma CLI (`prisma migrate`) because schema migrations require a direct non-pooled connection.

> Always point `backend/.env.test` to a **separate test database** so automated tests never touch development data.

#### Option B: Local PostgreSQL via Docker Compose (Quick Evaluator Setup)

Because Supabase is used strictly as standard PostgreSQL via Prisma, evaluators can run both isolated databases (`events_dev` and `events_test`) locally in one command:

```bash
docker compose up -d --wait
```

Uncomment the local `DATABASE_URL` / `DIRECT_URL` lines in `backend/.env` (`events_dev`) and `backend/.env.test` (`events_test`).

### 3. Apply Migrations, Generate Prisma Client, and Seed the Admin User

```bash
# Generate Prisma Client & migrate development database
npm run prisma:generate --workspace=backend
npm run prisma:migrate:deploy --workspace=backend

# Seed the idempotent admin account (configured via SEED_ADMIN_* in backend/.env)
npm run db:seed --workspace=backend
```

Apply migrations to the separate **test** database (example using local Docker `events_test`, or replace with your Supabase test URLs):

```powershell
$env:DATABASE_URL="postgresql://postgres:postgres@localhost:5432/events_test?schema=public"
$env:DIRECT_URL="postgresql://postgres:postgres@localhost:5432/events_test?schema=public"
npm run prisma:migrate:deploy --workspace=backend
```

### 4. Run the Full-Stack Application Locally

```bash
# Terminal 1 — Express API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — React Vite SPA (http://localhost:5173)
npm run dev:frontend
```

Default seeded admin account (from `backend/.env.example`):

- **Email**: `admin@eventsys.local`
- **Password**: `ChangeMeAdmin123!`

## API Reference

All errors follow `{ "error": { "code": string, "message": string } }`.

| Method   | Endpoint                    | Auth / Role | Description                                                                            |
| -------- | --------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| `POST`   | `/api/auth/register`        | Public      | Register a `"user"` account (`201`). Never accepts a client-supplied `role`.           |
| `POST`   | `/api/auth/login`           | Public      | Authenticate with email/password and receive a Bearer JWT (`200`).                     |
| `GET`    | `/api/events`               | JWT         | List upcoming events (`startsAt > now`) ordered by start time (`200`).                 |
| `GET`    | `/api/events/search`        | JWT         | Search by `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`. |
| `POST`   | `/api/events`               | JWT + Admin | Create an event (`201`). Duplicate `eventCode` returns `409`.                          |
| `PUT`    | `/api/events/:id`           | JWT + Admin | Update an event (`200`). Colliding `eventCode` returns `409`.                          |
| `DELETE` | `/api/events/:id`           | JWT + Admin | Delete an event (`204`).                                                               |
| `POST`   | `/api/events/:id/add-seats` | JWT + Admin | Atomically add `seats >= 1` to an event (`200`).                                       |
| `POST`   | `/api/events/:id/book`      | JWT         | Book `tickets >= 1` inside an atomic DB transaction (`201`).                           |
| `GET`    | `/api/bookings/me`          | JWT         | List the logged-in user's bookings with event summaries and locked `totalPrice`.       |
| `POST`   | `/api/bookings/:id/cancel`  | JWT (Owner) | Cancel an upcoming `confirmed` booking atomically and return seats (`200`).            |

## Available Scripts

Run from the repository root:

| Script                  | Description                                              |
| ----------------------- | -------------------------------------------------------- |
| `npm run dev:backend`   | Start the Express backend in watch mode                  |
| `npm run dev:frontend`  | Start the Vite React frontend dev server                 |
| `npm run test`          | Run all backend (unit + Supertest + DB) & frontend tests |
| `npm run test:backend`  | Run backend Vitest suites                                |
| `npm run test:frontend` | Run frontend Vitest + React Testing Library suites       |
| `npm run typecheck`     | Run TypeScript type checking across all workspaces       |
| `npm run lint`          | Run ESLint across the monorepo                           |
| `npm run format:check`  | Check Prettier formatting                                |
| `npm run build`         | Build backend and frontend workspaces                    |

## Test Report

All **84 tests across 15 test suites** pass (`npm run test`), including the live PostgreSQL separate-test-DB concurrency test against `events_test`.

### Backend (`@event-sys/backend` — 10 files, 65 passed)

| Test Suite                                         | Tests | Scope                                                                             |
| -------------------------------------------------- | ----- | --------------------------------------------------------------------------------- |
| `tests/config/env.test.ts`                         | 10    | Zod env validation (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `.env.test`)      |
| `tests/config/prisma.test.ts`                      | 3     | DI Prisma client factory and `SELECT 1` DB connectivity probe                     |
| `tests/prisma/seedAdmin.test.ts`                   | 7     | `SEED_ADMIN_*` validation, bcrypt hashing, idempotent `Role.admin` upsert adapter |
| `tests/services/auth.service.test.ts`              | 8     | `BcryptPasswordService`, `JwtTokenService`, `AuthService` register/login rules    |
| `tests/services/event.service.test.ts`             | 10    | Unique `eventCode` (`409`) on create & update, upcoming clock filter, `addSeats`  |
| `tests/services/booking.service.test.ts`           | 10    | Ticket bounds, past-event guard, `totalPrice` snapshot, cancellation rules        |
| `tests/http/auth.routes.test.ts`                   | 8     | Supertest `/api/auth/*`, JWT `401`, Admin `403`, `{ error: { code, message } }`   |
| `tests/http/events.routes.test.ts`                 | 4     | Supertest `/api/events/*` CRUD, multi-criteria search, `add-seats`, RBAC          |
| `tests/http/bookings.routes.test.ts`               | 4     | Supertest `/book`, `/me`, `/cancel`, price snapshot, parallel burst concurrency   |
| `tests/integration/booking.db.integration.test.ts` | 1     | Live PostgreSQL 10-way concurrent booking race for 3 seats (zero overselling)     |

- **Backend v8 coverage**: `src/services` **97.89% lines** (`auth`, `booking`, `event`, `password` services 100% lines), `src/controllers` **98% lines**, `src/routes` / `src/validators` / `src/errors` **100% lines**, overall **78.15% lines**.

### Frontend (`@event-sys/frontend` — 5 files, 19 passed)

| Test Suite                          | Tests | Scope                                                                              |
| ----------------------------------- | ----- | ---------------------------------------------------------------------------------- |
| `src/test/App.test.tsx`             | 1     | Unauthenticated entry redirect to Sign In                                          |
| `src/test/auth.test.tsx`            | 8     | Axios error extraction, Login/Register Zod forms, RBAC route guards, logout cache  |
| `src/test/eventsDashboard.test.tsx` | 4     | Upcoming list, disabled Book on sold-out/past events, search filters, booking flow |
| `src/test/myBookings.test.tsx`      | 3     | User bookings list, conditional Cancel button (upcoming confirmed only), errors    |
| `src/test/adminEvents.test.tsx`     | 3     | Admin create (`409` duplicate code), edit, add seats, delete, `Past` event badge   |

- **Frontend v8 coverage**: `src/pages` **96.58% lines**, `src/components` **89.53% lines**, `src/context` **93.33% lines**, `src/validators` **100% lines**, overall **80.64% lines**.

To regenerate full HTML and CLI coverage reports locally:

```bash
npm run test:coverage --workspace=backend
npm run test:coverage --workspace=frontend
```

## Screenshots

_Add screenshots of the running application under `docs/screenshots/` before final submission:_

- **Sign In & Register**: `docs/screenshots/auth.png`
- **Upcoming Events & Search Filters**: `docs/screenshots/events-dashboard.png`
- **Ticket Booking Modal**: `docs/screenshots/booking-modal.png`
- **My Bookings & Cancellation**: `docs/screenshots/my-bookings.png`
- **Admin Events Console**: `docs/screenshots/admin-events.png`

## Test Report

All **84 tests across 15 test suites** pass (`npm run test`), including the live PostgreSQL separate-test-DB concurrency test against `events_test`.

### Backend (`@event-sys/backend` — 10 files, 65 passed)

| Test Suite                                         | Tests | Scope                                                                             |
| -------------------------------------------------- | ----- | --------------------------------------------------------------------------------- |
| `tests/config/env.test.ts`                         | 10    | Zod env validation (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `.env.test`)      |
| `tests/config/prisma.test.ts`                      | 3     | DI Prisma client factory and `SELECT 1` DB connectivity probe                     |
| `tests/prisma/seedAdmin.test.ts`                   | 7     | `SEED_ADMIN_*` validation, bcrypt hashing, idempotent `Role.admin` upsert adapter |
| `tests/services/auth.service.test.ts`              | 8     | `BcryptPasswordService`, `JwtTokenService`, `AuthService` register/login rules    |
| `tests/services/event.service.test.ts`             | 10    | Unique `eventCode` (`409`) on create & update, upcoming clock filter, `addSeats`  |
| `tests/services/booking.service.test.ts`           | 10    | Ticket bounds, past-event guard, `totalPrice` snapshot, cancellation rules        |
| `tests/http/auth.routes.test.ts`                   | 8     | Supertest `/api/auth/*`, JWT `401`, Admin `403`, `{ error: { code, message } }`   |
| `tests/http/events.routes.test.ts`                 | 4     | Supertest `/api/events/*` CRUD, multi-criteria search, `add-seats`, RBAC          |
| `tests/http/bookings.routes.test.ts`               | 4     | Supertest `/book`, `/me`, `/cancel`, price snapshot, parallel burst concurrency   |
| `tests/integration/booking.db.integration.test.ts` | 1     | Live PostgreSQL 10-way concurrent booking race for 3 seats (zero overselling)     |

- **Backend v8 coverage**: `src/services` **97.89% lines** (`auth`, `booking`, `event`, `password` services 100% lines), `src/controllers` **98% lines**, `src/routes` / `src/validators` / `src/errors` **100% lines**, overall **78.15% lines**.

### Frontend (`@event-sys/frontend` — 5 files, 19 passed)

| Test Suite                          | Tests | Scope                                                                              |
| ----------------------------------- | ----- | ---------------------------------------------------------------------------------- |
| `src/test/App.test.tsx`             | 1     | Unauthenticated entry redirect to Sign In                                          |
| `src/test/auth.test.tsx`            | 8     | Axios error extraction, Login/Register Zod forms, RBAC route guards, logout cache  |
| `src/test/eventsDashboard.test.tsx` | 4     | Upcoming list, disabled Book on sold-out/past events, search filters, booking flow |
| `src/test/myBookings.test.tsx`      | 3     | User bookings list, conditional Cancel button (upcoming confirmed only), errors    |
| `src/test/adminEvents.test.tsx`     | 3     | Admin create (`409` duplicate code), edit, add seats, delete, `Past` event badge   |

- **Frontend v8 coverage**: `src/pages` **96.58% lines**, `src/components` **89.53% lines**, `src/context` **93.33% lines**, `src/validators` **100% lines**, overall **80.64% lines**.

To regenerate full HTML and CLI coverage reports locally:

```bash
npm run test:coverage --workspace=backend
npm run test:coverage --workspace=frontend
```

## Screenshots

_Add screenshots of the running application under `docs/screenshots/` before final submission:_

- **Sign In & Register**: `docs/screenshots/auth.png`
- **Upcoming Events & Search Filters**: `docs/screenshots/events-dashboard.png`
- **Ticket Booking Modal**: `docs/screenshots/booking-modal.png`
- **My Bookings & Cancellation**: `docs/screenshots/my-bookings.png`
- **Admin Events Console**: `docs/screenshots/admin-events.png`

## Development Workflow

- Strict **Red-Green-Refactor** TDD for every backend and frontend feature.
- Conventional commits (`chore:`, `test:`, `feat:`, `refactor:`, `docs:`) with transparent AI co-authorship trailers (`Co-authored-by: gemini-code-assist[bot] <176961590+gemini-code-assist[bot]@users.noreply.github.com>`).

## My AI Usage

### AI Tools Used

- **Gemini (via Antigravity)** — used as a pair-programming assistant across all phases of the kata.

### How I Used AI

- **Phase 1 (Project Setup)**: Checked npm package peer-dependency compatibility before installation (pinning TypeScript 5.9 for `typescript-eslint` compatibility and Prisma 6.19.3 for native Supabase `DATABASE_URL` + `DIRECT_URL` support), scaffolded the npm workspaces monorepo, configured ESLint 10 flat config, Prettier, Vite/Tailwind v4, Vitest, and applied Red-Green-Refactor TDD to Zod environment parsing and the DI-friendly Prisma connection helper.
- **Phase 2 (Database Schema, Migrations, Seed & Evaluator Docker Setup)**: Designed the PostgreSQL schema (`users`, `events`, `bookings`, `Role`, `BookingStatus`) with `UUID` primary keys, `DECIMAL` monetary types, `TIMESTAMPTZ` timestamps, and search indexes; generated the initial SQL migration via `prisma migrate diff` and layered database-level `CHECK` constraints; added an optional `docker-compose.yml` (`events_dev` + `events_test`) so evaluators can run the suite locally without provisioning Supabase projects; implemented the idempotent `seedAdmin` logic via strict TDD and deduplicated Zod issue formatting into `formatZodIssues`.
- **Phase 3 (Backend REST API, JWT/RBAC & Concurrency)**: Executed three separate Red-Green-Refactor cycles (Auth/JWT, Events CRUD/Search, Bookings/Cancellation/Concurrency); structured constructor-injected repository and service interfaces; authored transactional atomic SQL updates (`UPDATE "events" ... WHERE "seats_available" >= $1` and atomic `confirmed → cancelled` transitions) alongside parallel `Promise.all` concurrency tests and a live PostgreSQL integration test suite.
- **Phase 4 (Frontend SPA & Live DB Verification)**: Configured local gitignored dev/test environment files, applied migrations to both databases, verified the live 10-way PostgreSQL concurrency test, and built the React SPA across three Red-Green-Refactor cycles (Axios JWT client & Auth forms, Events Dashboard/Search & BookingModal, My Bookings & Admin Events Console), then refactored shared UI primitives (`AuthCardLayout`, `AlertBanner`, `EventSearchBar`, `CategoryBadge`, `ModalShell`, `AdminEventForm`) and route-level `React.lazy` code-splitting.
- **Phase 5 (Polish & Documentation)**: Audited every kata requirement against the codebase, verified full monorepo test/coverage/lint/typecheck/build output, and completed the README API reference and AI usage documentation.

### Reflection

- **Impact on workflow & discipline**: Pairing with AI under strict phase boundaries and Red-Green-Refactor gates significantly accelerated boilerplate, test scaffolding, and refactoring while keeping each commit atomic and reviewable.
- **Key manual checks & real-world catches**:
  - Verified live tool output at every step rather than trusting generated code blindly, catching real integration issues immediately: Windows Git CRLF checkouts breaking Prettier LF checks (resolved with `.gitattributes`), Express 5's read-only `req.query` getter (parsed cleanly without mutation), TanStack Query v5 passing mutation context as a second argument into `mutationFn` (wrapped API calls explicitly), React Testing Library needing explicit `afterEach(cleanup)` when Vitest globals are disabled, and GitHub linking the template email `<AI@users.noreply.github.com>` to an unrelated GitHub account (`@ai`), which we caught and replaced with a safe non-user noreply address.
  - Keeping business rules in constructor-injected services and verifying concurrency both in fast HTTP tests and against live PostgreSQL gave high confidence that edge cases (duplicate event codes on update, price snapshot immutability, double cancellation, oversell bursts) are thoroughly guarded.

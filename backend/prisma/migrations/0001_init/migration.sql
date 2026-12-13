-- CreateEnum
CREATE TYPE "Role" AS ENUM ('user', 'admin');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('confirmed', 'cancelled');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'user',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "event_code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "venue" VARCHAR(200) NOT NULL,
    "category" VARCHAR(80) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ticket_price" DECIMAL(10,2) NOT NULL,
    "seats_available" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "tickets" INTEGER NOT NULL,
    "total_price" DECIMAL(12,2) NOT NULL,
    "booked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "BookingStatus" NOT NULL DEFAULT 'confirmed',
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "events_event_code_key" ON "events"("event_code");

-- CreateIndex
CREATE INDEX "events_starts_at_idx" ON "events"("starts_at");

-- CreateIndex
CREATE INDEX "events_category_idx" ON "events"("category");

-- CreateIndex
CREATE INDEX "events_ticket_price_idx" ON "events"("ticket_price");

-- CreateIndex
CREATE INDEX "bookings_user_id_booked_at_idx" ON "bookings"("user_id", "booked_at");

-- CreateIndex
CREATE INDEX "bookings_event_id_idx" ON "bookings"("event_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Defense-in-depth invariants enforced at the database layer alongside service-layer rules
ALTER TABLE "events"
    ADD CONSTRAINT "events_ticket_price_non_negative" CHECK ("ticket_price" >= 0),
    ADD CONSTRAINT "events_seats_available_non_negative" CHECK ("seats_available" >= 0);

ALTER TABLE "bookings"
    ADD CONSTRAINT "bookings_tickets_positive" CHECK ("tickets" >= 1),
    ADD CONSTRAINT "bookings_total_price_non_negative" CHECK ("total_price" >= 0),
    ADD CONSTRAINT "bookings_cancelled_at_matches_status" CHECK (
        ("status" = 'confirmed' AND "cancelled_at" IS NULL)
        OR ("status" = 'cancelled' AND "cancelled_at" IS NOT NULL)
    );

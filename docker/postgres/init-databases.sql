-- Automatically creates the dedicated test database on first Postgres container initialization
-- so automated tests never touch development data.
CREATE DATABASE events_test;

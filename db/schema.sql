-- HomeRoom schema (HomeRoom.md §7). Safe to run more than once.
-- Only the tables needed for step 2 (join + roster) are here so far;
-- add the rest of §7 as each step lands.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS units (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_name  text NOT NULL,
  topic         text NOT NULL,
  grade         text NOT NULL,
  mission       jsonb,
  join_code     text NOT NULL UNIQUE,
  pbm_on        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS students (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id       uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  display_name  text NOT NULL,
  joined_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS students_unit_joined_idx
  ON students (unit_id, joined_at);

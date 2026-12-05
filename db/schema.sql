-- HomeRoom schema (HomeRoom.md §7). Safe to run more than once.
-- Tables for steps 1–2 (unit builder, join + roster) are here so far;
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

-- Step 1 (unit builder): each unit has 3 skills; each skill has pre/post questions.
CREATE TABLE IF NOT EXISTS skills (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id       uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  name          text NOT NULL,
  position      int  NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS skills_unit_idx ON skills (unit_id, position);

CREATE TABLE IF NOT EXISTS questions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id       uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  skill_id      uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  phase         text NOT NULL CHECK (phase IN ('pre', 'post')),
  position      int  NOT NULL DEFAULT 0,
  prompt        text NOT NULL,
  choices       jsonb NOT NULL,
  answer_index  int  NOT NULL CHECK (answer_index BETWEEN 0 AND 3)
);

CREATE INDEX IF NOT EXISTS questions_unit_phase_idx
  ON questions (unit_id, phase, position);

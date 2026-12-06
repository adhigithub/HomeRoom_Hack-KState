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

-- Steps 3 + 5 (quizzes): one row per student, skill and phase.
-- score = correct / total for that skill (0 to 1). Time-series: a TimescaleDB
-- hypertable on taken_at, so the dashboard can chart class gain over time.
-- Hypertables need the time column in every unique key, so the primary key is
-- (id, taken_at); "one attempt per phase" is enforced in lib/quiz.ts.
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id            uuid NOT NULL DEFAULT gen_random_uuid(),
  student_id    uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  skill_id      uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  phase         text NOT NULL CHECK (phase IN ('pre', 'post')),
  correct       int  NOT NULL CHECK (correct >= 0),
  total         int  NOT NULL CHECK (total > 0),
  score         numeric(5, 4) NOT NULL CHECK (score BETWEEN 0 AND 1),
  taken_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, taken_at)
);

SELECT create_hypertable('quiz_attempts', by_range('taken_at'), if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS quiz_attempts_student_idx
  ON quiz_attempts (student_id, phase, taken_at DESC);
CREATE INDEX IF NOT EXISTS quiz_attempts_skill_idx
  ON quiz_attempts (skill_id, phase, taken_at DESC);

-- Each answer a student picked, so the post-quiz screen can show what was right and wrong.
CREATE TABLE IF NOT EXISTS quiz_responses (
  student_id    uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  question_id   uuid NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  choice_index  int  NOT NULL, -- 0-3 = A-D, -1 = "I don't know" (pre-quiz only)
  answered_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, question_id)
);
ALTER TABLE quiz_responses DROP CONSTRAINT IF EXISTS quiz_responses_choice_index_check;
ALTER TABLE quiz_responses ADD CONSTRAINT quiz_responses_choice_index_check
  CHECK (choice_index BETWEEN -1 AND 3);

-- Step 4 (explanation board). author_student_id is null for the teacher's own.
-- status: pending (Learner, awaiting teacher) | live | flagged (shown with reason) | hidden.
CREATE TABLE IF NOT EXISTS explanations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  skill_id           uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  author_student_id  uuid REFERENCES students(id) ON DELETE CASCADE,
  author_is_teacher  boolean NOT NULL DEFAULT false,
  text               text NOT NULL,
  source             text NOT NULL DEFAULT 'typed' CHECK (source IN ('typed', 'voice')),
  status             text NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending', 'live', 'flagged', 'hidden')),
  check_status       text NOT NULL DEFAULT 'ok' CHECK (check_status IN ('ok', 'possible_error')),
  check_reason       text,
  challenger_of      uuid REFERENCES explanations(id) ON DELETE SET NULL,
  upvotes            int  NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CHECK (author_is_teacher OR author_student_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS explanations_skill_idx ON explanations (skill_id, created_at);

-- Every time a student opens an explanation. Time-series (hypertable on opened_at):
-- the credit engine only counts opens before the reader's post-quiz.
CREATE TABLE IF NOT EXISTS views (
  id              uuid NOT NULL DEFAULT gen_random_uuid(),
  explanation_id  uuid NOT NULL REFERENCES explanations(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  opened_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, opened_at)
);

SELECT create_hypertable('views', by_range('opened_at'), if_not_exists => TRUE);

CREATE INDEX IF NOT EXISTS views_explanation_idx ON views (explanation_id, student_id);
CREATE INDEX IF NOT EXISTS views_student_idx ON views (student_id, opened_at DESC);

-- Level per student per skill (§5.3). Missing row = learner. Written by the credit engine.
CREATE TABLE IF NOT EXISTS levels (
  student_id  uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  skill_id    uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  level       text NOT NULL DEFAULT 'learner' CHECK (level IN ('learner', 'explainer', 'mentor')),
  PRIMARY KEY (student_id, skill_id)
);

-- "Got it" / "Still confused" taps on an explanation (step 4, simplified board).
-- Marks a Learn step done and tells the teacher which explanations aren't landing.
CREATE TABLE IF NOT EXISTS explanation_feedback (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  explanation_id  uuid NOT NULL REFERENCES explanations(id) ON DELETE CASCADE,
  student_id      uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  helped          boolean NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS explanation_feedback_student_idx
  ON explanation_feedback (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS explanation_feedback_explanation_idx
  ON explanation_feedback (explanation_id);

-- Demo classmates (teacher's "Add demo data" button) and the Vision check-in:
-- mission_accepted_at is set when a student taps "I understand" on the mission screen.
ALTER TABLE students ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE students ADD COLUMN IF NOT EXISTS mission_accepted_at timestamptz;

-- Step 6 (credit engine). Recomputed from scratch for a unit each run
-- (delete for the unit, then insert), using the unit's PBM setting.
-- learner_student_id is null for PBM-off credits (upvotes have no learner).
CREATE TABLE IF NOT EXISTS credits (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id             uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  helper_student_id   uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  learner_student_id  uuid REFERENCES students(id) ON DELETE CASCADE,
  skill_id            uuid NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  amount              numeric(8, 4) NOT NULL,
  computed_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS credits_unit_helper_idx ON credits (unit_id, helper_student_id);

-- Board order per skill, written by the credit engine (rank 1 = top).
CREATE TABLE IF NOT EXISTS explanation_scores (
  explanation_id  uuid PRIMARY KEY REFERENCES explanations(id) ON DELETE CASCADE,
  unit_id         uuid NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  rank            int  NOT NULL,
  score           numeric(10, 4) NOT NULL,
  readers         int  NOT NULL,
  lift_sum        numeric(10, 4) NOT NULL,
  computed_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS explanation_scores_unit_idx ON explanation_scores (unit_id);

-- Demo teacher explanations aren't tied to a demo student, so they carry their own marker.
ALTER TABLE explanations ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

-- Mentor picks the next mission (HomeRoom.md §5.3): one of units.mission.alternatives.
-- next_mission holds the chosen mission; the picker must be a Mentor in this unit.
ALTER TABLE units ADD COLUMN IF NOT EXISTS next_mission jsonb;
ALTER TABLE units ADD COLUMN IF NOT EXISTS next_mission_by uuid REFERENCES students(id) ON DELETE SET NULL;
ALTER TABLE units ADD COLUMN IF NOT EXISTS next_mission_at timestamptz;

-- Mentor certificate on Solana devnet: signature of the memo written when the pick was made.
ALTER TABLE units ADD COLUMN IF NOT EXISTS next_mission_tx text;

-- AI summary of the Results page (lib/resultsSummary.ts). The key is a hash of the numbers it was
-- written from, so it is rewritten only when the results change.
ALTER TABLE units ADD COLUMN IF NOT EXISTS results_summary jsonb;
ALTER TABLE units ADD COLUMN IF NOT EXISTS results_summary_key text;
ALTER TABLE units ADD COLUMN IF NOT EXISTS results_summary_at timestamptz;

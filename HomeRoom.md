# AGENTS.md: HomeRoom

> Context file for AI coding agents working on this repo. Read it fully before writing code.
> The product name is **HomeRoom** (capital H, capital R, one word). Keep it in one constant (`APP_NAME`) in `lib/config.ts`.
> **Every screen must follow the design system in section 15.** Read it before building any UI.

---

## 1. What we're building (one paragraph)

HomeRoom is a classroom web app where **students earn credit and authority only when their help actually improves a classmate.** A teacher creates a unit (e.g. arc length in Calc 2), students join by QR code, take a pre-quiz, post or speak explanations of the concepts, then take a post-quiz. A helper earns credit only for the improvement their explanation caused **above the class average**. Explanations are ranked by how much they helped readers learn, not by likes, so a student's explanation can beat the teacher's. Students who prove mastery unlock real roles (write quiz questions, lead a mini-lesson, pick the next unit's mission).

**One-liner:** "You don't get credit for being popular. You get credit for actually helping someone learn."

---

## 2. Context: the hackathon

| Item | Detail |
|---|---|
| Event | Hack Cats / Hack K-State 2026, Kansas State University, Manhattan KS, Dec 4–6, ~36 hours, in person |
| Team | Arvindh Sriram + Ameya Dhakappa (KU CS) |
| Main track | **Koch**, judged on **Principle Based Management (PBM)**, Charles Koch's management framework |
| Other tracks | Education (if offered, unconfirmed) |
| MLH prizes | Best Use of Gemini API, Best Use of ElevenLabs, Best Use of Tiger Data, Best Use of DigitalOcean, xAI raffle (Cursor + Grok bot, described in README) |
| Not used | GoDaddy (removed on purpose; do not add a custom domain) |

**What judges want:** proof that PBM was *applied* in the product (not just mentioned), novelty, real value, a ~4-minute live demo (problem → fix → live demo → special feature), a flowchart first in the README.

**Priority order for every decision:** a working, reliable demo flow > PBM visible in the product > polish > extra features.

---

## 3. PBM in one page (needed to name things correctly)

**5 dimensions** (use these current names in UI copy and docs, not the old "Decision Rights / Incentives"):

| Dimension | Meaning | Where it shows up in the product |
|---|---|---|
| Vision | Create the most value for others | Every unit starts with a real-world **mission** |
| Virtue & Talents | Right values + right skills | Strength-based team roles; Gemini error checker; teacher flags |
| Knowledge | Share knowledge, invite challenge, test ideas | **Competing explanations** ranked by learning results |
| Comparative Advantage | People do what they're relatively best at; decision rights are earned | **Levels per skill** (Learner → Explainer → Mentor) |
| Motivation | Reward matches value created | **Credit only for measured learning gains** |

**8 values:** Integrity, Stewardship & Compliance, Principled Entrepreneurship, Transformation, Knowledge, Humility, Respect, Self-Actualize.

**How the dimensions connect (the demo story):** Jordan's explanation helps Maya improve (Knowledge) → Jordan earns credit (Motivation) → he unlocks Mentor (Comparative Advantage) → he picks the next unit's mission (Vision). If his explanation is wrong, the teacher flags it (Virtue & Talents) and the chain reverses.

**Real-world backing (for the pitch, not code):** school districts already use *outcomes-based contracting*, paying tutoring companies more when students actually improve. We apply the same idea peer-to-peer.

---

## 4. The flow (7 steps)

```
1. Teacher creates a unit ──(Gemini: mission + 3 alternatives + pre/post quizzes)
        ↓
2. Students join ──(QR code / join code → join page, no account; live roster)
        ↓
3. Pre-quiz ──(5 questions; sets each student's baseline per skill)
        ↓
4. Explanation board ──(type OR speak ≤60 s → ElevenLabs Scribe → Gemini cleanup + error check;
        ↓                "I can explain this better" challengers; Listen = Gemini translate + ElevenLabs TTS)
5. Post-quiz ──(same skills, same difficulty)
        ↓
6. Credit engine ──(credit, rankings, levels; PBM switch toggles rules)   ← THE CORE
        ↓
7. Results ──(student value ledger + unlocked roles; teacher dashboard + slipping-student alerts)
        ↓
   loop: a Mentor picks the next unit's mission from Gemini's 3 alternatives → back to step 1
```

**Practice Mode** (stretch): short problem sets with the same explanation board and credit system, no mission/teams. For drill-heavy subjects like calculus.

**Unit-level, not per-lesson:** one unit spans several class days.

---

## 5. Core mechanics (implement exactly)

### 5.1 Credit for real learning gains (Motivation)

For each learner `s` and skill `k`:

```
Δ_s          = post_score(s, k) - pre_score(s, k)
Δ_class_avg  = mean over all students in the unit of Δ for skill k
extra_gain_s = max(0, Δ_s - Δ_class_avg)
helpers_s    = distinct authors of explanations for skill k that s OPENED
               before taking the post-quiz (exclude s's own explanations)
credit to each helper h in helpers_s = extra_gain_s / |helpers_s|
```

Rules:
- Only count explanations the learner **opened** (a row in `views`) **before** their post-quiz timestamp.
- Never credit a student for their own improvement.
- Teacher-authored explanations can be "helpers" for ranking purposes, but teachers don't get a ledger.
- Flagged/hidden explanations earn nothing.
- Credit **never** changes grades.

### 5.2 Explanation ranking (Knowledge + challenge process)

Smoothed score so one lucky reader can't win:

```
explanation_score = (sum of extra_gain of its readers + 1) / (number of readers + 2)
```

Rank explanations per skill by `explanation_score` desc. Tie-break: more readers, then older first.

### 5.3 Levels per skill (Comparative Advantage)

| Level | Can do | Earned by | Lost by |
|---|---|---|---|
| Learner | Join, learn, post explanations (need teacher review) | Default | — |
| Explainer | Explanations go live without teacher review | Post-quiz ≥ 80% on the skill **or** ≥ 3 helper credits on it | A teacher-upheld "incorrect" flag on their explanation |
| Mentor | Write quiz questions (teacher-approved), lead a 5-min mini-lesson, pick the next mission from 3 options | Mastery (≥ 80%) on all unit skills **and** ≥ 10 total helper credits | Same as above, plus teacher spot checks |

Levels are **per skill** (Mentor in "set up the integral", Learner in another). Thresholds are demo design choices; keep them in one config file.

### 5.4 PBM switch

A teacher-screen toggle that recomputes with different rules on the same data:

| | PBM **off** (classrooms today) | PBM **on** |
|---|---|---|
| Credit | Upvotes / likes on explanations | Measured extra learning gain (5.1) |
| Top explanation | Teacher's explanation pinned first | Ranked by `explanation_score` (5.2) |
| Authority | Fixed by role; no levels | Earned levels (5.3) |

Implement as a parameter `pbm=on|off` on the credit endpoint. The demo flips it live and the rankings visibly reorder.

### 5.5 Fair-play rules

- Pre-quiz scores far below a student's history → flag for teacher (simple heuristic is fine).
- Credit is relative to class average (so tanking the pre-quiz doesn't help much).
- Ledgers are private by default; class sees only top explanations.
- Teacher can hide any explanation; Gemini suggests flags but the teacher decides.

---

## 6. Tech stack

| Layer | Choice | Prize |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript + Tailwind** | — |
| AI | **Gemini API**: mission/quiz generation, explanation error checks, voice-transcript cleanup, translation, teacher summary | Best Use of Gemini |
| Voice in | **ElevenLabs Scribe (speech to text)**, REST/batch endpoint: record in browser, send clip on stop | Best Use of ElevenLabs |
| Voice out | **ElevenLabs text to speech**, stock voices, multilingual | Best Use of ElevenLabs |
| Database | **Tiger Data** (managed Postgres + TimescaleDB). `quiz_attempts` and `views` as time-series (hypertables) | Best Use of Tiger Data |
| Real-time | Poll every 2 s (simplest). Postgres LISTEN/NOTIFY only if time allows | — |
| QR codes | `qrcode.react` | — |
| Hosting | **DigitalOcean App Platform**, deploy from GitHub; free `*.ondigitalocean.app` URL is the QR target | Best Use of DigitalOcean |
| Dev tools | Cursor + a Grok bot (describe both in README for the xAI raffle) | xAI raffle |

### Environment variables (`.env.local`, and DigitalOcean env vars in prod; never commit)

```
DATABASE_URL=            # Tiger Data connection string
GEMINI_API_KEY=
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=     # stock voice
NEXT_PUBLIC_APP_URL=     # public URL used in QR codes
```

**Model names / SDK versions:** check the current docs for Gemini and ElevenLabs before hardcoding; keep model IDs in config.

---

## 7. Data model (minimum)

```
units          id, teacher_name, topic, grade, mission JSONB, join_code (unique), pbm_on bool, created_at
skills         id, unit_id, name
questions      id, unit_id, skill_id, phase ('pre'|'post'), prompt, choices JSONB, answer_index
students       id, unit_id, display_name, joined_at
quiz_attempts  id, student_id, skill_id, phase ('pre'|'post'), score numeric, taken_at   -- time-series
explanations   id, skill_id, author_student_id (nullable), author_is_teacher bool,
               text, source ('typed'|'voice'), status ('pending'|'live'|'flagged'|'hidden'),
               check_status ('ok'|'possible_error'), check_reason, challenger_of (nullable),
               upvotes int default 0, created_at
views          id, explanation_id, student_id, opened_at                                -- time-series
credits        id, unit_id, helper_student_id, learner_student_id, skill_id, amount, computed_at
levels         student_id, skill_id, level ('learner'|'explainer'|'mentor')
```

Notes: credits are **recomputed** (idempotent: delete for unit, then insert) each time the credit endpoint runs. **Never store audio**; store only the transcript/cleaned text.

---

## 8. API contract (agreed; don't change without telling both teammates)

| Endpoint | Body / params | Returns |
|---|---|---|
| `POST /api/units` | `{ topic, grade }` | `{ unitId, joinCode, mission, alternatives, skills, preQuiz, postQuiz }` |
| `POST /api/join` | `{ joinCode, name }` | `{ studentId, unitId }` |
| `GET /api/units/:id/roster` | — | `[{ studentId, name, joinedAt }]` |
| `POST /api/quiz` | `{ studentId, skillId, phase, answers }` | `{ score }` |
| `GET /api/explanations?skillId=&pbm=` | — | ranked list |
| `POST /api/explanations` | `{ skillId, authorStudentId?, authorIsTeacher?, text, challengerOf? }` | `{ id, checkStatus, checkReason }` |
| `POST /api/explanations/voice` | multipart audio (≤ 60 s) + `skillId, authorStudentId` | `{ id, transcript, cleanedText, checkStatus, checkReason }` |
| `POST /api/views` | `{ explanationId, studentId }` | `{ ok }` |
| `POST /api/units/:id/credits?pbm=on\|off` | — | `{ credits, rankings, levels }` |
| `GET /api/units/:id/dashboard` | — | `{ rankings, ledgers, alerts, mentorCandidates }` |
| `POST /api/tts` | `{ text, language }` | audio (Gemini translates if language ≠ en, then ElevenLabs TTS) |

All Gemini calls must request **JSON output**, validate it (e.g. zod), and retry once on bad output.

---

## 9. Gemini & ElevenLabs usage (examples)

**Mission generator prompt (shape):**
```
Turn this school topic into a real-world mission for {grade} students.
Topic: {topic}.
Return JSON with: mission_title, who_it_helps, why_it_matters, three_alternatives (array of 3),
skills (array of 3 names), pre_quiz and post_quiz (5 multiple-choice questions each, matched difficulty,
each with prompt, choices[4], answer_index, skill).
```

Demo example: topic "Arc length, Calc 2" → mission "Build the coaster track": hill shaped like y = (1/3)x^(3/2) from x = 0 to 12 (tens of meters), track $500/m. Answer: L = ∫₀¹² √(1 + x/4) dx = 56/3 ≈ 18.67 → ≈ 186.7 m ≈ $93,300.

**Explanation checker:** input explanation + skill → `{ status: 'ok'|'possible_error', reason }`. Example catch: "use √(1 + f'(x))" → "derivative must be squared."

**Voice explanation:** browser `MediaRecorder` → `POST /api/explanations/voice` → ElevenLabs Scribe transcript → Gemini cleans into a clear explanation + runs the checker → saved as `source='voice'`. Delete audio immediately.

**Listen:** play button on every explanation → `/api/tts` → stock ElevenLabs voice. "Listen in Spanish" = Gemini translate → TTS.

---

## 10. Privacy & safety (non-negotiable)

- Users may be minors. Display names only; no emails, no accounts for the demo.
- **Never store audio** after transcription. **Never clone student voices**; stock voices only.
- No grades stored; credit/levels never affect grades.
- Ledgers private by default.
- Mention FERPA/COPPA as future compliance work in the README; don't claim compliance.

---

## 11. Work split (alternating down the flowchart)

| Step | Owner |
|---|---|
| 1. Unit builder + Gemini mission/quizzes | Ameya |
| 2. QR join + live roster | Arvindh |
| 3 + 5. Pre/post quizzes + scoring | Ameya |
| 4. Explanation board, challengers, views, Gemini checker | Arvindh |
| 4b. Voice input (Scribe) + Listen (TTS + translate) | Arvindh |
| 6. Credit engine + rankings | Arvindh |
| PBM switch (toggle + off/on rules) | Ameya |
| 7. Results: ledger, levels + Mentor unlock, teacher dashboard + alerts | Ameya |
| Deploy (DigitalOcean) | Ameya |
| Seed data | Ameya |

Shared: README + flowchart, Devpost, Cursor + Grok bot write-up, demo rehearsal.

---

## 12. Seed data (demo must never start empty)

- 1 unit: "Arc length, Calc 2", coaster mission, 3 skills: *set up the integral*, *find and square f'(x)*, *evaluate the integral*.
- 12 students incl. **Maya** (pre 2/5 → post 5/5), **Jordan** (5/5, becomes Mentor), **Diego** (listens in Spanish), **Alex** (low activity → dashboard alert), **Priya** (near Mentor).
- Explanations: teacher's formula-first one; **Jordan's** "zoom in, tiny triangle, Pythagorean theorem" one; one **wrong** one ("√(1 + f'(x))") that the checker flags.
- Views + post-quiz scores such that with **PBM on**, Jordan's explanation ranks #1 and Jordan earns 2 credits from Maya (+3 gain vs +1 class avg); with **PBM off**, the teacher's explanation is #1.
- A **reset script** (`npm run reset-demo`) that restores this state before judging.

---

## 13. Priorities & checkpoints

| Priority | Feature |
|---|---|
| P0 | Unit creation (Gemini) · QR join · explanation board + challenger · pre/post quiz + credit formula + ledger |
| P1 | Ranking by learning · levels + unlocks · teacher dashboard · **voice input (Scribe)** · **Listen (TTS)** · PBM switch |
| P2 | Gemini checker + teacher flags · Listen in Spanish |
| P3 | Strengths quiz + team roles · Practice Mode · Gemini teacher summary |

**Checkpoints (hours from start ~Fri 11 p.m.):**
- **H12:** create unit → join → explain → quizzes → credit works end to end. If not, drop P2/P3.
- **H22:** Jordan speaks an explanation → Maya listens → credit → Mentor unlock → PBM switch flips rankings. If ranking/levels aren't done, use seeded badges.
- **H30:** teacher dashboard + deployed on DigitalOcean. If dashboard isn't done, show roster + rankings only.
- **Final hours:** README (flowchart first), 3 rehearsals, backup video, reset script.

**Rule:** protect the demo flow. Cut from the bottom of the priority list, never the top.

---

## 14. Demo script (4 min), so features match it

1. Problem (stat + flowchart): 70% of educators call engagement a major concern; apps reward popularity, not learning.
2. Teacher types "Arc length" → mission appears → QR on screen → **judges scan and join**.
3. Teacher's explanation posted → Jordan **speaks** a better one → Maya taps **Listen** (also in Spanish).
4. Post-quiz results (seeded) → Jordan's explanation overtakes the teacher's → Jordan earns credit for Maya's +2 above average.
5. Jordan levels up to Mentor → picks next unit's mission.
6. Teacher dashboard → alert on a quiet student.
7. **Flip the PBM switch** off/on: "Same class, same data. We only changed the management philosophy, and the results changed."

---

## 15. Design system (all agents must follow this)

### 15.1 The idea

HomeRoom should feel like **a well-made school object**: a gradebook, a chalkboard, a hall pass. Calm, printed, confident. It should look like a small team of designers made it for teachers, **not** like an AI demo.

Three words: **paper, ink, chalk.**

### 15.2 What makes UI look AI-generated (never do these)

- Purple/blue/pink gradients, gradient text, glowing borders, "aurora" backgrounds
- Glassmorphism, frosted blur panels, heavy drop shadows, floating cards on gradients
- Sparkle ✨ / magic-wand / robot icons, "AI-powered" badges, "Generate with AI" buttons
- Emojis in UI copy or headings
- Every element in a rounded-2xl card with a shadow; pill-shaped everything
- Centered hero with a giant headline + subtitle + two buttons
- Generic 3-column feature grids with icons in colored circles
- Inter/system font everywhere at one weight; low-contrast gray-on-gray text
- Lorem ipsum, "Welcome back! 👋", "Unlock your potential", "Seamless", "Revolutionize"
- Skeleton shimmer and bouncy animations everywhere

AI features stay **invisible**: say what happened ("Mission written", "Possible error: the derivative must be squared"), never "AI is thinking…". Use "Writing your mission…" for loading.

### 15.3 Color tokens (use only these)

| Token | Hex | Use |
|---|---|---|
| `paper` | `#F7F4EC` | App background (warm off-white, like notebook paper) |
| `card` | `#FFFFFF` | Surfaces that hold content |
| `ink` | `#1C1F23` | Primary text |
| `ink-soft` | `#5B616B` | Secondary text, labels |
| `rule` | `#DDD6C7` | Borders, dividers (like ruled lines) |
| `board` | `#1E3A32` | Chalkboard green: teacher header, projector screens, primary buttons |
| `chalk` | `#F2EFE6` | Text on `board` |
| `pencil` | `#E8A317` | The ONE accent: credit, "lift", level-ups, the PBM switch "on" state |
| `redpen` | `#B5341F` | Errors, flagged explanations, slipping-student alerts |
| `pass` | `#2F7D4F` | Correct answers, "worked", success |

Rules: one accent (`pencil`) per screen region. No other hues. No gradients. Color always pairs with text or an icon (never color alone).

### 15.4 Typography

| Role | Font | Size / weight |
|---|---|---|
| Headings, mission titles | **Fraunces** (serif, Google Fonts), opsz on | 28–40 px, 600 |
| UI + body | **IBM Plex Sans** | 15–16 px body, 13 px labels; 400 / 500 / 600 |
| Numbers, join codes, scores, credit | **IBM Plex Mono** | tabular figures |

- Join code on the projector: Plex Mono, 96 px+, letter-spaced, `chalk` on `board`.
- Section labels: 12 px, uppercase, 0.08em tracking, `ink-soft`.
- Line length max ~68 characters for explanation text.
- Math renders with KaTeX, never as plain `sqrt(...)`.

### 15.5 Shape, spacing, depth

- Spacing scale: 4, 8, 12, 16, 24, 32, 48. Pages use generous whitespace, left-aligned layouts.
- Radius: **6 px** for cards and inputs, **4 px** for buttons and chips. Nothing fully round except avatars/initials.
- Borders over shadows: cards are `card` + 1 px `rule` border. Max one subtle shadow (`0 1px 0 rule`) for the active element.
- Max content width 1120 px (teacher), single column (student, mobile-first, 16 px side padding).

### 15.6 Signature components (build these once, reuse everywhere)

| Component | Look |
|---|---|
| **Header** | Teacher: solid `board` bar, "HomeRoom" wordmark in Fraunces `chalk`, unit name, join code chip. Student: thin `paper` bar with unit name + their display name. |
| **Join screen (projector)** | Full-screen `board`. Huge mono join code, QR code on a `card` square, live roster appearing as chalk-colored names in a grid. Feels like writing on the board. |
| **Mission card** | `card` with a 4 px `board` left border. Fraunces title, "Who it helps" / "Why it matters" as labeled rows. No illustration. |
| **Explanation card** | Author initials (square, 4 px radius) + name + level badge · text (max 68 ch) · footer row: Listen button, "I can explain this better", reader count. Rank number in mono at the left margin like a gradebook row. Flagged = `redpen` left border + reason. |
| **Credit chip ("lift")** | Mono `+2.0 lift` on `pencil` at 15% tint with `pencil` text-darkened border. The only yellow on most screens. |
| **Level badge** | Small caps text in a bordered box: `LEARNER` (rule), `EXPLAINER` (ink), `MENTOR` (pencil). No icons/trophies. |
| **Quiz** | One question per screen on mobile, big tap targets (min 48 px), choices as bordered rows with A/B/C/D in mono. |
| **Voice button** | Hold-to-talk, square with 6 px radius, `board` fill, mic icon + "Hold to explain (60s)". While recording: `redpen` dot + mm:ss timer in mono. No waveform animations. |
| **PBM switch** | Looks like a physical labeled toggle: "PBM OFF / PBM ON" in small caps; ON = `pencil`. Placed top-right of the teacher dashboard; flipping it reorders rankings with a short (150 ms) position transition. |
| **Teacher dashboard** | **Table-first**, like a gradebook: rows = students, columns = pre, post, Δ, lift given, level, alert. Mono numbers right-aligned. Alerts as `redpen` text, not red backgrounds. Charts only where they add something (one small line chart of class gain over time). |
| **Value ledger (student)** | A receipt-style list: "Helped Maya on *square f'(x)* · +2.0 lift". Total at bottom in mono. |

### 15.7 Icons, imagery, motion

- Icons: **Lucide**, 1.5 px stroke, 18–20 px, `ink` or `ink-soft`. Never decorative-only.
- No stock photos, no 3D blobs, no AI illustrations. If a visual is needed, use simple line drawings or the chalkboard texture (flat color only).
- Motion: 150–200 ms ease-out, only for state changes (rank reorder, level-up, roster join). Level-up = the badge changes and the chip pulses once. No confetti.

### 15.8 Voice & copy

- Short, plain, teacher-like. Sentence case. No exclamation marks except the level-up line.
- Say what happened and what to do: "Jordan's explanation helped 4 classmates improve." / "Alex hasn't opened anything this unit."
- Name things with HomeRoom's own words: **mission, explanation, lift, level, Mentor, ledger**. Don't say "points", "XP", "coins".
- Empty states teach the next step: "No explanations yet. Be the first to explain *set up the integral*."

### 15.9 Accessibility & projector mode

- WCAG AA contrast minimum (all token pairs above pass on their intended backgrounds).
- Visible focus rings: 2 px `pencil` outline, 2 px offset.
- Everything keyboard reachable; Listen and Voice buttons have text labels, not icon-only.
- `?projector=1` on teacher screens: `board` background, larger type (+25%), hides secondary controls.

### 15.10 Tailwind setup

```ts
// tailwind.config.ts (excerpt)
theme: {
  extend: {
    colors: {
      paper: '#F7F4EC', card: '#FFFFFF', ink: '#1C1F23', 'ink-soft': '#5B616B',
      rule: '#DDD6C7', board: '#1E3A32', chalk: '#F2EFE6',
      pencil: '#E8A317', redpen: '#B5341F', pass: '#2F7D4F',
    },
    fontFamily: {
      display: ['Fraunces', 'serif'],
      sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
      mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
    },
    borderRadius: { DEFAULT: '6px', sm: '4px' },
  },
}
```

Load fonts with `next/font/google`. Build shared components in `components/ui/` and reuse them; don't restyle per page.

**Before shipping any screen, check:** Would this look at home printed in a school planner? Is there exactly one accent? Any gradient, sparkle, or emoji? If yes, remove it.

---

## 16. Coding conventions for agents

- TypeScript strict. Validate all external input and all Gemini JSON with zod.
- Keep thresholds, model IDs, and PBM rules in `lib/config.ts`.
- Keep the credit engine **pure and unit-tested** (`lib/credit.ts`): input rows → output credits/rankings/levels. Test the seed scenario (Jordan = 2 credits from Maya; rankings flip with PBM on/off).
- API keys only on the server (route handlers). Never expose them to the client.
- Mobile-first student UI; teacher UI designed for a laptop + projector.
- Small, frequent commits. Don't change the DB schema or API contract without flagging it.
- If something in this file conflicts with what the team says in chat, the team wins; update this file.

---

## 17. Out of scope (don't build)

Real auth/accounts, grade-book integrations (Canvas/Google Classroom), payments, custom domain/GoDaddy, voice cloning, storing audio, an AI tutor that replaces peer help.

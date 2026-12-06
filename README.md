![How HomeRoom works: teacher, students and what happens behind the scenes](docs/flowchart.png)

# HomeRoom

**You don't get credit for being popular. You get credit for actually helping someone learn.**

HomeRoom turns one-size-fits-all lessons into peer teaching, where help is measured by how much a classmate actually learns and rewarded with Principle Based Management.

**Live:** [homeroom.wiki](https://homeroom.wiki) · Built for **Hack K-State 2026** (Koch track: Principle Based Management)

---

## The problem

In most classrooms everyone gets the same lesson, even with tools like Nearpod. Students who are behind stay behind because nothing is personalized to them, and students who understand the material never get credit for helping the ones who don't.

HomeRoom makes classmates the teachers. After a pre-quiz, each student explains the skills they already know and learns the skills they don't from a classmate's explanation. A post-quiz then measures what actually helped. An explanation's author earns credit only when a classmate who read it improved more than the class average. The top helper becomes a Mentor and picks what the class learns next.

---

## Judging criteria

| Criterion | What we built |
|---|---|
| **Design** | One visual language across every screen: a chalkboard palette, serif headings, large tap targets for phones. Students answer one question per screen. Long content is collapsed until needed. Explanations can be heard aloud in English or Spanish, and motion respects reduced-motion settings. |
| **Completion** | Deployed and live at [homeroom.wiki](https://homeroom.wiki). The full loop works end to end: create a unit → join by QR → pre-quiz → explain and learn → post-quiz → credit → Mentor → next unit. **Simulate AI Students** fills a class so the whole story can be shown on one device. |
| **Learning** | Gains are measured, not guessed: each pre-quiz and post-quiz pair is scored per skill. Students who missed a skill get a classmate's explanation, a study coach and practice questions. After the post-quiz, each student reviews both quizzes with the right answers. Teachers get a growth chart and an AI summary of who still needs help. |
| **Technology** | Next.js 16, Groq (strict JSON schema output validated with zod), ElevenLabs (speech-to-text and text-to-speech), Tiger Data (Postgres with TimescaleDB hypertables for timing-sensitive credit), Solana (Mentor certificates as on-chain memos) and DigitalOcean App Platform, on a GoDaddy Registry `.wiki` domain. |

---

## How it works

1. **Teacher creates a unit.** Type a topic; Groq writes a real-world mission, 3 skills, a pre-quiz and a post-quiz.
2. **Students join** by QR code or join code (no accounts), then read the mission: who uses this topic and why it matters to them.
3. **Pre-quiz.** Each student's starting point per skill. "I don't know" is an option, so guesses don't count as mastery.
4. **Explain or learn.** Skills a student already knows, they explain (typed or spoken). Skills they missed, they learn from the classmate explanation that has helped most so far, read aloud with ElevenLabs. A study coach and practice questions help if they're still stuck.
5. **Post-quiz.** Same skills, new questions. Afterwards students see their improvement, review both quizzes and see how the class helped each other.
6. **Credit engine.** Each student's improvement above the class average is credited to the explanations they read before the post-quiz.
7. **Results.** The teacher sees an AI summary, a growth chart, the class through a PBM lens and a gradebook with alerts.
8. **Mentor.** The top helper earns Mentor and picks the next unit's mission. The certificate is recorded on Solana, with no names on-chain.

Flip the **PBM switch** on the teacher's board and the same data is ranked the way most classrooms work today: the teacher's explanation is pinned on top and credit comes from likes. Same class, same quizzes, different results.

---

## Principle Based Management in the product

PBM is Koch's framework for running an organization like a healthy market: people are rewarded for the value they create for others, authority is earned, and the best idea wins no matter who it comes from. Each of its five dimensions is a feature in HomeRoom, and the Results page measures each one for the class.

| PBM dimension | What it means | Where it is in HomeRoom |
|---|---|---|
| **Vision** | Create real value for others | Every unit starts as a real-world mission, not a worksheet. A Mentor picks the next one. |
| **Virtue & Talents** | Integrity and the skills to contribute | The AI checks explanations for errors and the teacher flags wrong ones. A flagged explanation earns no credit and costs its author their level. |
| **Knowledge** | Share knowledge, invite challenge, test with measures | Anyone can post a competing explanation. Explanations are ranked by measured learning, so a student's can outrank the teacher's. |
| **Comparative Advantage** | Contribute where you're strongest; decision rights are earned | Students explain the skills they mastered and learn the rest. Levels are per skill: Learner → Explainer → Mentor. |
| **Motivation** | Reward the value created, not the activity | Credit only comes from a classmate's measured improvement above the class average. Posting, likes and volume earn nothing. |

The **study coach** follows the same rules. It never gives answers: it gives a hint and points the student to the classmate explanation that has helped others most, so the classmate who explained it still earns the credit.

---

## How credit is calculated

For each student and each skill:

1. **Gain** = post-quiz score − pre-quiz score.
2. **Extra gain** = gain − the class's average gain (never below 0).
3. The extra gain is **split equally** among the authors of the explanations that student opened **before** their post-quiz. Their own explanations and flagged ones don't count.
4. **Ranking score** for an explanation = (total extra gain of its readers + 1) ÷ (readers + 2), so one lucky reader can't push an explanation to #1.
5. **Levels:**
   - **Explainer:** 80% on that skill, or 3+ credits on it.
   - **Mentor:** 80% on every skill plus enough total credit for the class size (half a credit per student, between 1 and 10).
   - **Flagged explanation:** that skill drops back to Learner.

**Why it's hard to game:** credit is measured against the class average, so tanking your own pre-quiz doesn't create credit; each quiz can be taken once; answers are graded only on the server; and credit never affects grades.

The math lives in [`lib/credit.ts`](lib/credit.ts) as pure functions, with unit tests in [`lib/credit.test.ts`](lib/credit.test.ts).

---

## Tech stack

| Layer | Technology | What it does |
|---|---|---|
| App | **Next.js 16** (App Router), TypeScript, Tailwind CSS v4 | Screens and API routes in one app |
| AI | **Groq** (`gpt-oss-120b`), Gemini as a manual backup | Writes missions and quizzes, checks explanations, powers the study coach and the Results summary. Every reply is validated with zod and retried once. |
| Voice | **ElevenLabs** Scribe + text-to-speech | Speak an explanation instead of typing it, talk to the study coach, and listen to explanations in English or Spanish. Audio is never stored. |
| Database | **Tiger Data** (PostgreSQL + TimescaleDB) | 12 tables. `quiz_attempts` and `views` are hypertables, because credit depends on timing: did a student read an explanation before their post-quiz? |
| Blockchain | **Solana** devnet (`@solana/kit`, Memo program) | Records each Mentor certificate as a memo transaction with hashed IDs, linked from the app to Solana Explorer |
| Hosting | **DigitalOcean** App Platform, **GoDaddy Registry** `.wiki` domain | Deploys from GitHub on every push to `main`; served at [homeroom.wiki](https://homeroom.wiki) |
| Math | KaTeX | Renders equations in quizzes and explanations |

---

## Screens

| Who | Route | Purpose |
|---|---|---|
| Anyone | `/` | Welcome screen, then teacher or student |
| Teacher | `/teacher/new` | Create a unit from a topic and grade |
| Teacher | `/teacher/[unitId]` | Mission, skills with their quiz questions, PBM tracker, Simulate AI Students |
| Teacher | `/teacher/[unitId]/join` | Projector view: join code, QR code, live roster |
| Teacher | `/teacher/[unitId]/board` | Review and flag explanations; the PBM switch |
| Teacher | `/teacher/[unitId]/results` | AI summary, growth chart, PBM lens, gradebook with alerts |
| Student | `/join` → `/mission/[unitId]` | Join the class and read the mission |
| Student | `/quiz/pre`, `/quiz/post` | The quizzes; after the post-quiz, answer review and class contributions |
| Student | `/learn/[unitId]` | A personal path: explain what you know, learn what you don't |
| Student | `/learn/[unitId]/[skillId]` | Explain or learn one skill, with the study coach and practice questions |
| Mentor | `/mentor/[unitId]` | Pick the next mission, recorded on Solana |

---

## Running it locally

**Requirements:** Node 20.9+ and a Postgres database with TimescaleDB (we use Tiger Data).

```bash
npm install
```

Create `.env.local` in the project root (see `.env.example`):

```bash
DATABASE_URL=postgres://...
GROQ_API_KEY=...
GEMINI_API_KEY=...            # optional backup AI
ELEVENLABS_API_KEY=...        # optional, enables voice
ELEVENLABS_VOICE_ID=...       # optional
SOLANA_SECRET_KEY=...         # optional, written by npm run solana:setup
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Then:

```bash
npm run db:setup       # create the tables and hypertables
npm run solana:setup   # optional: create a devnet wallet for Mentor certificates
npm run dev            # http://localhost:3000
```

Fund the Solana wallet at [faucet.solana.com](https://faucet.solana.com) (devnet). Phones need HTTPS for the microphone: run `npm run dev:https` to test voice from a phone on the same Wi-Fi.

**Try it on one device:** create a unit, join as a student on your phone and take the pre-quiz, then click **Simulate AI Students** on the teacher page to fill the class.

### Tests

```bash
npm test             # credit engine, quiz grading and math rendering
npm run e2e:credit   # full credit story against a running server
```

---

## Privacy

- Students use a display name only. No accounts, no emails.
- Voice recordings are transcribed and discarded. Student voices are never cloned.
- Mentor certificates on Solana contain hashed IDs only, never names.
- Credit and levels never affect grades.

---

## Team

- **Ameya:** unit builder and AI mission generation, pre- and post-quizzes, credit engine, PBM switch, voice study coach, DigitalOcean deploy
- **Arvindh:** setup and database, joining and the projector screen, explanation board, voice, AI checks, PBM tracker, demo classmates, results page, Mentor mission pick, Solana certificates, post-quiz review

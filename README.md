# HomeRoom

**You don't get credit for being popular. You get credit for actually helping someone learn.**

HomeRoom is a classroom app where students explain ideas to each other, and the explanations are ranked by how much they helped classmates improve on a quiz, not by likes. When an explanation helps a classmate improve more than the class average, its author earns credit. Students who earn enough credit unlock Mentor and get to pick the class's next mission.

Built for **Hack K-State 2026** (Koch track: Principle Based Management).

---

## How it works

```mermaid
flowchart TD
    A["1. Teacher creates a unit<br/>AI writes a real-world mission,<br/>3 skills, a pre-quiz and a post-quiz"] --> B["2. Students join<br/>QR code or join code, then read the mission"]
    B --> C["3. Pre-quiz<br/>5 questions: each student's starting point per skill"]
    C --> D["4. Explanation board<br/>Students type or speak explanations<br/>AI flags likely mistakes, teacher reviews<br/>Anyone can post a better one"]
    D --> E["5. Post-quiz<br/>Same skills, new questions"]
    E --> F["6. Credit engine<br/>Improvement above the class average,<br/>credited to the explanations each student read"]
    F --> G["7. Results<br/>Rankings, levels and the teacher gradebook"]
    G --> H["Mentor picks the next mission"]
    H -.-> A

    S{{"PBM switch<br/>ON: rank by measured learning<br/>OFF: teacher pinned, rank by likes"}} -.-> F
```

### The demo story

1. Jordan writes an explanation of a skill.
2. Maya reads it, and her post-quiz score jumps more than the class average.
3. Jordan earns credit for Maya's improvement, and Jordan's explanation rises above the teacher's.
4. With enough credit, Jordan becomes a Mentor and chooses the next unit's mission.
5. If Jordan's explanation had been wrong, the teacher flags it, and Jordan earns nothing and loses the level.

Flip the **PBM switch** on the teacher's board and the same data gets ranked the way most classrooms work today: the teacher's explanation is pinned on top and credit comes from likes. Same class, same quizzes, different results. The only thing that changed is the management philosophy.

---

## Principle Based Management in the product

Principle Based Management (PBM) is Koch's framework for running an organization like a healthy market: people are rewarded for the value they create for others, authority is earned, and the best idea wins no matter who it comes from. Each of its five dimensions is a feature in HomeRoom, not just a line in the pitch.

| PBM dimension | What it means | Where it is in HomeRoom |
|---|---|---|
| **Vision** | Create real value for others | Every unit starts as a real-world mission, not a worksheet. A Mentor picks the next one. |
| **Virtue & Talents** | Integrity and the skills to contribute | The AI checks explanations for errors and the teacher flags wrong ones. A flagged explanation earns no credit and costs its author their level. |
| **Knowledge** | Share knowledge, invite challenge, test with measures | Anyone can post a competing explanation. Explanations are ranked by measured learning, so a student's can outrank the teacher's. |
| **Comparative Advantage** | People contribute where they're relatively strongest, and decision rights are earned | Levels are set per skill: Learner → Explainer → Mentor. A student can mentor one skill and still be learning another. |
| **Motivation** | Reward the value created, not the activity | Credit only comes from a classmate's measured improvement above the class average. Posting, likes and volume earn nothing. |

The **study coach** follows the same rules. Students can type or talk to it (ElevenLabs), but it never gives answers. It gives a hint and sends the student to the classmate explanation that has helped others most, so the classmate who explained it is still the one who earns the credit. The AI supports peer learning instead of replacing it.

The teacher's page includes a **PBM tracker** that measures each dimension for the class, for example how much of the missed material the class recovered, and how many explanations were challenged and then tested against results.

---

## How credit is calculated

For each student and each skill:

1. **Gain** = post-quiz score − pre-quiz score (as a share of questions, scaled to the quiz length).
2. **Extra gain** = gain − the class's average gain (never below 0).
3. The extra gain is **split equally** among the authors of the explanations that student opened **before** their post-quiz. Their own explanations and flagged ones don't count.
4. **Ranking score** for an explanation = (total extra gain of its readers + 1) ÷ (readers + 2). The +1 and +2 cushion keeps one lucky reader from pushing an explanation to #1.
5. **Levels:**
   - **Explainer:** 80% on that skill, or 3+ credits on it.
   - **Mentor:** 80% on every skill and 10+ credits in total.
   - **Flagged explanation:** that skill drops back to Learner.

**Why it's hard to game:**
- Credit is measured against the class average, so tanking your own pre-quiz doesn't create credit.
- Each quiz can be taken once.
- Answers are graded only on the server, so the answer key never reaches students' phones.
- Credit never affects grades.

The math lives in [`lib/credit.ts`](lib/credit.ts) as pure functions with unit tests in [`lib/credit.test.ts`](lib/credit.test.ts).

---

## Tech stack

| Layer | Technology | What it does |
|---|---|---|
| Frontend + backend | **Next.js 16** (App Router), TypeScript, Tailwind CSS v4 | One app for the screens and the API routes |
| AI | **Groq** (`gpt-oss-120b`), with Gemini as a backup | Writes missions and quizzes, checks explanations for errors, cleans up voice transcripts. Every response is validated with zod and retried once if invalid. A hand-checked backup unit keeps the demo running if the AI is unavailable. |
| Voice | **ElevenLabs** Scribe + text-to-speech | Students can speak an explanation instead of typing it, ask the study coach out loud, and tap Listen to hear explanations and coach replies. Audio is never stored. |
| Database | **Tiger Data** (PostgreSQL + TimescaleDB) | 11 tables. `quiz_attempts` and `views` are hypertables, because credit depends on timing: did a student read an explanation before their post-quiz? |
| Math display | KaTeX | Renders equations in quizzes and explanations |

---

## Screens

| Who | Route | Purpose |
|---|---|---|
| Teacher | `/teacher/new` | Create a unit from a topic and grade |
| Teacher | `/teacher/[unitId]` | Mission, skills, quizzes, PBM tracker, "How credit works" panel, demo classmates |
| Teacher | `/teacher/[unitId]/join` | Projector view: join code, QR code, live roster |
| Teacher | `/teacher/[unitId]/board` | Review and flag explanations; the PBM switch |
| Teacher | `/teacher/[unitId]/results` | Class gains, PBM view of the class, gradebook with alerts |
| Student | `/join` → `/mission/[unitId]` | Join the class and accept the mission |
| Student | `/quiz/pre`, `/quiz/post` | The quizzes |
| Student | `/learn/[unitId]` | A personal path through each skill's explanations |
| Student | `/learn/[unitId]/[skillId]` | Read the best classmate explanation, or ask the **study coach** (type or talk) |
| Mentor | `/mentor/[unitId]` | Pick the next mission |

---

## Running it locally

**Requirements:** Node 20+ and a Postgres database with TimescaleDB (we use Tiger Data).

```bash
npm install
```

Create `.env.local` in the project root:

```bash
DATABASE_URL=postgres://...
GROQ_API_KEY=...
GEMINI_API_KEY=...            # optional backup AI
ELEVENLABS_API_KEY=...        # optional, enables voice
ELEVENLABS_VOICE_ID=...       # optional
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Then:

```bash
npm run db:setup     # create the tables and hypertables
npm run dev          # http://localhost:3000
```

Phones need HTTPS to use the microphone. Run `npm run dev:https` to test voice from a phone on the same Wi-Fi.

**Try it with one device:** create a unit, then click **Simulate AI Students** on the teacher page. That adds three demo classmates with AI-written explanations and quiz results, so the full story (credit, rankings, the PBM switch) plays out right away.

### Tests

```bash
npm test             # credit engine, quiz grading and math rendering unit tests
npm run e2e:credit   # full story against a running server: Jordan helps Maya, the switch flips the ranking
```

---

## Privacy

- Students use a display name only. There are no accounts and no emails.
- Voice recordings are transcribed and discarded, never stored. Student voices are never cloned.
- Credit and levels never affect grades.

---

## Team

- **Ameya:** unit builder and AI mission generation, pre- and post-quizzes, credit engine, PBM switch
- **Arvindh:** setup and database, joining and the projector screen, explanation board, voice, AI checks, PBM tracker, demo classmates, results page, Mentor mission pick

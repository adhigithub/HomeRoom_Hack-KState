import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { LiveRefresh } from "@/components/ui/LiveRefresh";
import { TeacherHeader } from "@/components/ui/TeacherHeader";
import { query } from "@/lib/db";
import { getResults, type Results, type SkillResult, type StudentResult } from "@/lib/results";
import { summaryKey } from "@/lib/resultsSummary";
import { AiSummary } from "./AiSummary";
import { GrowthChart } from "./GrowthChart";

// Results (step 7, teacher): how the class did after the post-quiz, in plain language,
// with each number tied to a PBM dimension so the story is easy to tell.

export const metadata: Metadata = { title: "Results · HomeRoom" };

export default function ResultsPage({ params }: PageProps<"/teacher/[unitId]/results">) {
  return (
    <Suspense fallback={<TeacherHeader />}>
      <ResultsView params={params} />
    </Suspense>
  );
}

async function ResultsView({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(unitId)) notFound();
  const r = await getResults(unitId);
  if (!r) notFound();
  const [row] = await query<{ join_code: string }>("SELECT join_code FROM units WHERE id = $1", [unitId]);

  return (
    <>
      <TeacherHeader unitName={r.topic} joinCode={row?.join_code} />
      <LiveRefresh />
      <main className="mx-auto w-full max-w-[1120px] px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label">Results</p>
            <h1 className="mt-1 font-display text-[36px] font-semibold leading-tight">How the class did</h1>
            <p className="mt-1 text-[15px] text-ink-soft">Updates live as students finish the post-quiz.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/teacher/${unitId}/board`} variant="secondary">
              Explanation board
            </ButtonLink>
            <ButtonLink href={`/teacher/${unitId}`} variant="secondary">
              Back to unit
            </ButtonLink>
          </div>
        </div>

        <AiSummary unitId={unitId} dataKey={summaryKey(r)} />
        <Headline r={r} />
        <GrowthChart students={r.students} classPre={r.totals.prePct} classPost={r.totals.postPct} />
        <PbmLens r={r} />
        <Skills skills={r.skills} />
        <Students students={r.students} />
      </main>
    </>
  );
}

// ---------- 1. Headline numbers ----------

function Headline({ r }: { r: Results }) {
  const t = r.totals;
  const stats = [
    {
      label: "Class score",
      value: t.prePct === null ? "—" : `${t.prePct}% → ${t.postPct}%`,
      note: "before → after, students who took both quizzes",
    },
    { label: "Missed points recovered", value: t.gapClosedPct === null ? "—" : `${t.gapClosedPct}%`, note: "of what they got wrong at the start" },
    { label: "Finished the post-quiz", value: `${t.finished}/${t.students}`, note: "students" },
    { label: "Need attention", value: String(t.alerts), note: "see the table below", alert: t.alerts > 0 },
  ];
  return (
    <section className="mt-8 grid gap-px overflow-hidden rounded-[6px] border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-card px-5 py-4">
          <p className="label">{s.label}</p>
          <p className={`mt-1 font-mono text-[28px] leading-tight ${s.alert ? "text-redpen" : ""}`}>{s.value}</p>
          <p className="mt-1 text-[13px] text-ink-soft">{s.note}</p>
        </div>
      ))}
    </section>
  );
}

// ---------- 2. PBM lens ----------

function PbmLens({ r }: { r: Results }) {
  const t = r.totals;
  const topHelper = [...r.students].sort((a, b) => b.credit - a.credit)[0];
  const studentTops = r.skills.filter((s) => s.best && !s.best.isTeacher).length;
  const ranked = r.skills.filter((s) => s.best).length;

  const cards = [
    {
      name: "Vision",
      idea: "Create value for others",
      value: t.gapClosedPct === null ? "—" : `${t.gapClosedPct}%`,
      text: `of the points students missed at the start were recovered. ${t.missionAccepted} of ${t.students} accepted the mission first.`,
    },
    {
      name: "Virtue & Talents",
      idea: "Contribute, with integrity",
      value: String(t.explanationsShared),
      text: `explanations shared by classmates. ${t.errorsCaught} possible error${t.errorsCaught === 1 ? "" : "s"} caught before anyone learned from ${t.errorsCaught === 1 ? "it" : "them"}.`,
    },
    {
      name: "Knowledge",
      idea: "Test ideas by results",
      value: ranked ? `${studentTops}/${ranked}` : "—",
      text: ranked
        ? `skills where a student's explanation helped more than any other, measured by quiz results, not likes.${t.challenges ? ` ${t.challenges} student${t.challenges === 1 ? "" : "s"} challenged an explanation.` : ""}`
        : "skills ranked so far. Explanations are ranked once readers take the post-quiz.",
    },
    {
      name: "Comparative Advantage",
      idea: "Work from your strengths",
      value: String(r.skills.reduce((n, s) => n + s.explaining, 0)),
      text: `times a student taught a skill they'd already mastered, instead of redoing it. ${t.explainers} Explainer${t.explainers === 1 ? "" : "s"}, ${t.mentors} Mentor${t.mentors === 1 ? "" : "s"} earned.`,
    },
    {
      name: "Motivation",
      idea: "Reward value, not activity",
      value: `+${t.credit}`,
      text:
        t.credit > 0 && topHelper
          ? `credit earned, only when a classmate improved more than the class. Most: ${topHelper.name} (+${topHelper.credit}).`
          : "credit earned so far. It comes only when a classmate improves more than the class.",
    },
  ];

  return (
    <section className="mt-10">
      <h2 className="label">Through the PBM lens</h2>
      <p className="mt-1 text-[14px] text-ink-soft">
        Koch&apos;s five dimensions of Principle Based Management, measured from what happened in this class.
        {!r.pbmOn && " (PBM is off on the board right now; these numbers use PBM rules.)"}
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => (
          <div key={c.name} className="flex flex-col rounded-[6px] border border-rule bg-card p-4">
            <p className="text-[15px] font-medium">{c.name}</p>
            <p className="text-[12px] text-ink-soft">{c.idea}</p>
            <p className="mt-3 font-mono text-[28px] leading-none">{c.value}</p>
            <p className="mt-2 text-[14px] leading-snug">{c.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---------- 3. Skills ----------

function Bar({ pct, tone }: { pct: number | null; tone: "before" | "after" }) {
  return (
    <div className="h-2.5 flex-1 overflow-hidden rounded-sm bg-rule/60" aria-hidden>
      <div className={`h-full ${tone === "after" ? "bg-board" : "bg-ink-soft/45"}`} style={{ width: `${pct ?? 0}%` }} />
    </div>
  );
}

function Skills({ skills }: { skills: SkillResult[] }) {
  return (
    <section className="mt-10">
      <h2 className="label">By skill</h2>
      <ul className="mt-3 divide-y divide-rule rounded-[6px] border border-rule bg-card">
        {skills.map((s) => (
          <li key={s.id} className="grid gap-4 px-5 py-4 md:grid-cols-[1.1fr_1.2fr_1.4fr] md:items-center">
            <div>
              <p className="text-[16px] font-medium">{s.name}</p>
              <p className="mt-0.5 text-[13px] text-ink-soft">
                {s.explaining} explained it · {s.learning} learned it
              </p>
            </div>
            <div className="flex flex-col gap-1.5 text-[13px]">
              <div className="flex items-center gap-3">
                <span className="w-12 text-ink-soft">Before</span>
                <Bar pct={s.prePct} tone="before" />
                <span className="w-10 text-right font-mono">{s.prePct === null ? "—" : `${s.prePct}%`}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-12">After</span>
                <Bar pct={s.postPct} tone="after" />
                <span className="w-10 text-right font-mono">{s.postPct === null ? "—" : `${s.postPct}%`}</span>
              </div>
            </div>
            <p className="text-[14px]">
              {s.best ? (
                <>
                  <span className="text-ink-soft">Most helpful: </span>
                  <span className="font-medium">
                    {s.best.isTeacher ? `${s.best.author} (teacher)` : s.best.author}
                  </span>
                  <span className="text-ink-soft">
                    . {s.best.readers} reader{s.best.readers === 1 ? "" : "s"}
                    {s.best.extra > 0 ? `, who beat the class average by ${s.best.extra} question${s.best.extra === 1 ? "" : "s"}` : ""}.
                  </span>
                </>
              ) : (
                <span className="text-ink-soft">No explanation has been tested by a post-quiz yet.</span>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- 4. Students (gradebook) ----------

function Students({ students }: { students: StudentResult[] }) {
  const pct = (n: number | null) => (n === null ? "—" : `${n}%`);
  return (
    <section className="mt-10">
      <h2 className="label">Students</h2>
      {students.length === 0 ? (
        <p className="mt-3 text-[15px] text-ink-soft">No students yet. Share the join code, or use &ldquo;Simulate AI Students&rdquo; on the unit page.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-[6px] border border-rule bg-card">
          <table className="w-full min-w-[760px] text-left text-[15px]">
            <thead className="border-b border-rule text-[12px] uppercase tracking-[0.08em] text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">Student</th>
                <th className="px-3 py-3 text-right font-medium">Before</th>
                <th className="px-3 py-3 text-right font-medium">After</th>
                <th className="px-3 py-3 text-right font-medium">Change</th>
                <th className="px-3 py-3 font-medium">Taught / learned</th>
                <th className="px-3 py-3 text-right font-medium">Credit</th>
                <th className="px-3 py-3 font-medium">Level</th>
                <th className="px-4 py-3 font-medium">Needs attention</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {students.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    {s.name}
                    {s.isAI && <span className="ml-2 rounded-sm border border-rule px-1 text-[11px] uppercase tracking-[0.08em] text-ink-soft">AI</span>}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-ink-soft">{pct(s.prePct)}</td>
                  <td className="px-3 py-3 text-right font-mono">{pct(s.postPct)}</td>
                  <td
                    className={`px-3 py-3 text-right font-mono ${
                      s.changePts === null ? "text-ink-soft" : s.changePts > 0 ? "text-pass" : s.changePts < 0 ? "text-redpen" : ""
                    }`}
                  >
                    {s.changePts === null ? "—" : `${s.changePts > 0 ? "+" : ""}${s.changePts}`}
                  </td>
                  <td className="px-3 py-3 text-[14px] text-ink-soft">
                    {s.explained + s.learned === 0 ? "—" : `taught ${s.explained} · learned ${s.learned}`}
                  </td>
                  <td className="px-3 py-3 text-right font-mono">
                    {s.credit > 0 ? (
                      <span title={`Helped ${s.helped} classmate${s.helped === 1 ? "" : "s"} beat the class average`}>+{s.credit}</span>
                    ) : (
                      <span className="text-ink-soft">0</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <LevelBadge level={s.level} />
                  </td>
                  <td className="px-4 py-3 text-[14px] text-redpen">{s.alert ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[13px] text-ink-soft">
        Change is in percentage points. Credit comes only from classmates who improved more than the class average.
        Scores never affect grades.
      </p>
    </section>
  );
}

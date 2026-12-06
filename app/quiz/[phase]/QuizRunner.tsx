"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MathText } from "@/components/ui/MathText";
import { StudentHeader } from "@/components/ui/StudentHeader";
import { PostSummary } from "./PostSummary";
import { useStudentSession } from "@/lib/studentSession";

// One question per screen, big tap targets, A–D in mono (§15.6 "Quiz").

type Phase = "pre" | "post";
type Question = { id: string; skillId: string; prompt: string; choices: string[] };
type SkillResult = { skillId: string; name: string; correct: number; total: number; score: number };
type QuizResult = { phase: Phase; correct: number; total: number; skills: SkillResult[] };
type QuizState =
  | { status: "open"; phase: Phase; unitTopic: string; questions: Question[] }
  | { status: "done"; phase: Phase; unitTopic: string; result: QuizResult }
  | { status: "locked"; phase: Phase; unitTopic: string; reason: string };

const LETTERS = ["A", "B", "C", "D"];
const IDK = -1; // "I don't know" on the pre-quiz
const TITLE: Record<Phase, string> = { pre: "Pre-quiz", post: "Post-quiz" };

// False during server render and hydration, true after: avoids flashing "join first".
const useHydrated = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

async function fetchState(studentId: string, phase: Phase): Promise<QuizState> {
  const res = await fetch(`/api/quiz?studentId=${encodeURIComponent(studentId)}&phase=${phase}`, {
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Couldn't load the quiz.");
  return data as QuizState;
}

export function QuizRunner({ phase }: { phase: Phase }) {
  const hydrated = useHydrated();
  const session = useStudentSession();
  const [state, setState] = useState<QuizState | null>(null);
  const [preResult, setPreResult] = useState<QuizResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const studentId = session?.studentId;

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await fetchState(studentId, phase);
        if (cancelled) return;
        setState(s);
        // After the post-quiz, show the pre-quiz next to it.
        if (s.status === "done" && phase === "post") {
          const pre = await fetchState(studentId, "pre");
          if (!cancelled && pre.status === "done") setPreResult(pre.result);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Couldn't load the quiz.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [studentId, phase]);

  const header = <StudentHeader unitName={state?.unitTopic} studentName={session?.name} />;

  if (!hydrated) return header;

  if (!session) {
    return (
      <>
        {header}
        <Shell>
          <h1 className="font-display text-[28px] font-semibold leading-tight">Join your class first</h1>
          <p className="mt-3 text-[16px] text-ink-soft">
            Scan the QR code on the board, or enter the join code.
          </p>
          <Link href="/join" className={primaryButton + " mt-8"}>
            Go to join page
          </Link>
        </Shell>
      </>
    );
  }

  if (loadError) {
    return (
      <>
        {header}
        <Shell>
          <p role="alert" className="text-[16px] text-redpen">{loadError}</p>
          <Link href="/join" className="mt-6 inline-block text-[15px] text-ink-soft underline underline-offset-4">
            Back to join page
          </Link>
        </Shell>
      </>
    );
  }

  if (!state) {
    return (
      <>
        {header}
        <Shell>
          <p className="text-[16px] text-ink-soft">Opening the {TITLE[phase].toLowerCase()}…</p>
        </Shell>
      </>
    );
  }

  return (
    <>
      {header}
      <Shell>
        {state.status === "locked" && (
          <>
            <p className="label">{TITLE[phase]}</p>
            <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight">Not open yet</h1>
            <p className="mt-3 text-[16px] text-ink-soft">{state.reason}</p>
            <Link href="/quiz/pre" className={primaryButton + " mt-8"}>
              Go to the pre-quiz
            </Link>
          </>
        )}
        {state.status === "done" && (
          <Results result={state.result} pre={preResult} unitId={session.unitId} studentId={session.studentId} />
        )}
        {state.status === "open" && (
          <QuizForm
            phase={phase}
            studentId={session.studentId}
            questions={state.questions}
            onDone={(result) => setState({ status: "done", phase, unitTopic: state.unitTopic, result })}
          />
        )}
      </Shell>
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-[480px] flex-1 px-4 py-8">{children}</main>;
}

const primaryButton =
  "flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk disabled:opacity-60";
const secondaryButton =
  "flex h-12 items-center justify-center rounded-sm border border-rule bg-card px-5 text-[16px] font-medium text-ink disabled:opacity-40";

function QuizForm({
  phase,
  studentId,
  questions,
  onDone,
}: {
  phase: Phase;
  studentId: string;
  questions: Question[];
  onDone: (r: QuizResult) => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = questions[index];
  const isLast = index === questions.length - 1;
  const answeredCount = Object.keys(answers).length;
  const allAnswered = answeredCount === questions.length;

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/quiz", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId,
          phase,
          answers: questions.map((qq) => ({ questionId: qq.id, choiceIndex: answers[qq.id] })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save your answers.");
      onDone(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your answers.");
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="label">{TITLE[phase]}</p>
        <p className="font-mono text-[13px] text-ink-soft">
          {index + 1} / {questions.length}
        </p>
      </div>
      {/* Progress as ruled ticks, one per question. */}
      <div className="mt-2 flex gap-1" aria-hidden>
        {questions.map((qq, i) => (
          <span
            key={qq.id}
            className={`h-1 flex-1 rounded-sm ${i === index ? "bg-ink" : answers[qq.id] !== undefined ? "bg-ink-soft" : "bg-rule"}`}
          />
        ))}
      </div>

      <h1 className="mt-6 text-[18px] font-medium leading-relaxed">
        <MathText text={q.prompt} />
      </h1>

      <fieldset className="mt-6">
        <legend className="sr-only">Choose one answer</legend>
        <div className="flex flex-col gap-2">
          {q.choices.map((choice, ci) => {
            const selected = answers[q.id] === ci;
            return (
              <button
                key={ci}
                type="button"
                aria-pressed={selected}
                onClick={() => setAnswers((a) => ({ ...a, [q.id]: ci }))}
                className={`flex min-h-12 items-center gap-3 rounded-[6px] border px-3 py-2 text-left text-[16px] transition-colors duration-150 ease-out ${
                  selected ? "border-ink bg-card ring-1 ring-ink" : "border-rule bg-card hover:border-ink-soft"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border font-mono text-[13px] ${
                    selected ? "border-ink bg-ink text-chalk" : "border-rule text-ink-soft"
                  }`}
                >
                  {LETTERS[ci]}
                </span>
                <MathText text={choice} />
              </button>
            );
          })}
          {/* Pre-quiz only: an honest "I don't know" (counts as not correct), so guesses
              don't put a student on Explain for a skill they haven't learned. */}
          {phase === "pre" &&
            (() => {
              const selected = answers[q.id] === IDK;
              return (
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: IDK }))}
                  className={`flex min-h-12 items-center gap-3 rounded-[6px] border px-3 py-2 text-left text-[16px] transition-colors duration-150 ease-out ${
                    selected ? "border-ink bg-card ring-1 ring-ink" : "border-dashed border-rule bg-card text-ink-soft hover:border-ink-soft"
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border font-mono text-[13px] ${
                      selected ? "border-ink bg-ink text-chalk" : "border-rule text-ink-soft"
                    }`}
                  >
                    ?
                  </span>
                  I don&apos;t know
                </button>
              );
            })()}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="mt-4 text-[15px] text-redpen">
          {error}
        </p>
      )}

      <div className="mt-8 flex gap-3">
        <button
          type="button"
          className={secondaryButton}
          disabled={index === 0 || submitting}
          onClick={() => setIndex((i) => i - 1)}
        >
          Back
        </button>
        {isLast ? (
          <button
            type="button"
            className={primaryButton}
            disabled={!allAnswered || submitting}
            onClick={submit}
          >
            {submitting ? "Saving…" : allAnswered ? "Submit answers" : `Answer all ${questions.length} first`}
          </button>
        ) : (
          <button
            type="button"
            className={primaryButton}
            disabled={answers[q.id] === undefined}
            onClick={() => setIndex((i) => i + 1)}
          >
            Next
          </button>
        )}
      </div>
    </div>
  );
}

function Results({
  result,
  pre,
  unitId,
  studentId,
}: {
  result: QuizResult;
  pre: QuizResult | null;
  unitId: string;
  studentId: string;
}) {
  const preBySkill = new Map(pre?.skills.map((s) => [s.skillId, s]) ?? []);
  const showChange = result.phase === "post" && pre;

  return (
    <div>
      <p className="label">{TITLE[result.phase]} done</p>
      <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight">
        <span className="font-mono">
          {result.correct} of {result.total}
        </span>{" "}
        correct
      </h1>
      <p className="mt-3 text-[16px] leading-relaxed text-ink-soft">
        {result.phase === "pre"
          ? "This is your starting point, not a grade. Next, read your classmates' explanations and post your own."
          : "Your change from the pre-quiz is how HomeRoom measures which explanations helped."}
      </p>

      <table className="mt-8 w-full border-collapse text-[15px]">
        <thead>
          <tr className="border-b border-rule text-left">
            <th className="label py-2 font-normal">Skill</th>
            {showChange && <th className="label py-2 text-right font-normal">Pre</th>}
            <th className="label py-2 text-right font-normal">{showChange ? "Post" : "Score"}</th>
            {showChange && <th className="label py-2 text-right font-normal">Change</th>}
          </tr>
        </thead>
        <tbody>
          {result.skills.map((s) => {
            const p = preBySkill.get(s.skillId);
            const change = p ? s.correct - p.correct : null;
            return (
              <tr key={s.skillId} className="border-b border-rule">
                <td className="py-3 pr-3">{s.name}</td>
                {showChange && (
                  <td className="py-3 text-right font-mono text-ink-soft">
                    {p ? `${p.correct}/${p.total}` : "–"}
                  </td>
                )}
                <td className="py-3 text-right font-mono">
                  {s.correct}/{s.total}
                </td>
                {showChange && (
                  <td className={`py-3 text-right font-mono ${change && change > 0 ? "text-pass" : "text-ink-soft"}`}>
                    {change === null ? "–" : change > 0 ? `+${change}` : String(change)}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>

      {result.phase === "post" && <PostSummary studentId={studentId} />}

      {result.phase === "pre" && (
        <Link href={`/learn/${unitId}`} className={primaryButton + " mt-8"}>
          Now learn from your classmates
        </Link>
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";
import { LevelBadge } from "@/components/ui/LevelBadge";
import { MathText } from "@/components/ui/MathText";
import type { Contributor, PostSummary as Summary } from "@/lib/postSummary";

// Shown under the post-quiz score: a folded answer review, then the class's contributions,
// so a student sees what to fix and how helping classmates earns credit (PBM).
// Contributions refresh every 30s: credit grows as classmates finish their post-quiz.

const LETTERS = ["A", "B", "C", "D"];
const TOP = 5;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function PostSummary({ studentId }: { studentId: string }) {
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/quiz/summary?studentId=${encodeURIComponent(studentId)}`, { cache: "no-store" });
      const out = await res.json().catch(() => null);
      if (!res.ok || !out) throw new Error(out?.error ?? "Couldn't load your summary.");
      setData(out as Summary);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't load your summary.");
    }
  }, [studentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load, then a slow refresh
    void load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    return () => clearInterval(id);
  }, [load]);

  if (error && !data) return <p className="mt-8 text-[15px] text-redpen">{error}</p>;
  if (!data) {
    return (
      <div className="mt-8 space-y-3" aria-label="Loading your summary">
        <div className="h-14 animate-pulse rounded-[6px] bg-rule/60" />
        <div className="h-40 animate-pulse rounded-[6px] bg-rule/60" />
      </div>
    );
  }

  return (
    <>
      {data.review && <AnswerReview items={data.review} />}
      <ClassContributions summary={data.class} />
    </>
  );
}

function AnswerReview({ items }: { items: NonNullable<Summary["review"]> }) {
  const wrong = items.filter((q) => q.chosenIndex !== q.answerIndex).length;
  return (
    <details className="group mt-8 rounded-[6px] border border-rule bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="text-[16px] font-medium">Review your answers</span>
        <span className="flex items-center gap-2 text-[14px]">
          <span className={wrong ? "text-redpen" : "text-pass"}>
            {wrong ? `${plural(wrong, "question")} to fix` : "All correct"}
          </span>
          <ChevronDown size={18} strokeWidth={1.75} className="text-ink-soft transition-transform duration-150 group-open:rotate-180" aria-hidden />
        </span>
      </summary>
      <ol className="divide-y divide-rule border-t border-rule">
        {items.map((q, i) => {
          const right = q.chosenIndex === q.answerIndex;
          return (
            <li key={i} className="flex gap-3 px-4 py-3">
              <span
                className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                  right ? "bg-pass/15 text-pass" : "bg-redpen/10 text-redpen"
                }`}
                aria-label={right ? "Correct" : "Incorrect"}
              >
                {right ? <Check size={14} strokeWidth={2.5} /> : <X size={14} strokeWidth={2.5} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] text-ink-soft">{q.skill}</p>
                <p className="mt-0.5 text-[15px] leading-snug">
                  <MathText text={q.prompt} />
                </p>
                {!right && q.chosenIndex !== null && (
                  <p className="mt-1.5 text-[14px] text-redpen">
                    <span className="font-medium">You picked {LETTERS[q.chosenIndex]}:</span>{" "}
                    <MathText text={q.choices[q.chosenIndex] ?? ""} />
                  </p>
                )}
                <p className={`mt-1 text-[14px] ${right ? "text-ink-soft" : "text-pass"}`}>
                  <span className="font-medium">
                    {right ? `You picked ${LETTERS[q.answerIndex]}:` : `Right answer ${LETTERS[q.answerIndex]}:`}
                  </span>{" "}
                  <MathText text={q.choices[q.answerIndex] ?? ""} />
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function ClassContributions({ summary }: { summary: Summary["class"] }) {
  const { contributors, totals } = summary;
  const you = contributors.find((c) => c.isYou);
  const top = contributors.slice(0, TOP);
  const youBelowTop = you && !top.includes(you);
  const rest = contributors.slice(TOP).filter((c) => c !== you);

  const message = !you
    ? null
    : you.credit > 0
      ? `Your explanations helped ${plural(you.helped, "classmate")} improve more than the class average. That's +${you.credit} credit.`
      : you.shared > 0
        ? "You shared explanations. Credit comes when a classmate who reads one improves more than the class average, and it can still grow as classmates finish."
        : "Credit comes from helping. Next unit, explain a skill you know, and you earn credit when a classmate who reads it improves.";

  return (
    <section className="mt-6 rounded-[6px] border border-rule bg-card">
      <div className="px-4 pt-4">
        <h2 className="font-display text-[22px] font-semibold leading-tight">How your class helped each other</h2>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat value={totals.shared} label="explanations shared" />
          <Stat value={totals.helped} label="times a classmate was helped" />
          <Stat value={totals.mentors} label={totals.mentors === 1 ? "Mentor" : "Mentors"} />
        </div>
        {message && (
          <p className="mt-4 rounded-sm border-l-4 border-pencil bg-pencil/10 px-3 py-2 text-[14px] leading-snug">{message}</p>
        )}
      </div>

      <ol className="mt-4 divide-y divide-rule border-t border-rule">
        {top.map((c, i) => (
          <ContributorRow key={c.id} c={c} rank={i + 1} />
        ))}
        {youBelowTop && <ContributorRow c={you} rank={contributors.indexOf(you) + 1} />}
      </ol>

      {rest.length > 0 && (
        <details className="group border-t border-rule">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 text-[14px] text-ink-soft [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">See everyone ({contributors.length})</span>
            <span className="hidden group-open:inline">Show less</span>
            <ChevronDown size={16} strokeWidth={1.75} className="transition-transform duration-150 group-open:rotate-180" aria-hidden />
          </summary>
          <ol className="divide-y divide-rule border-t border-rule">
            {rest.map((c) => (
              <ContributorRow key={c.id} c={c} rank={contributors.indexOf(c) + 1} />
            ))}
          </ol>
        </details>
      )}

      <p className="border-t border-rule px-4 py-2.5 text-[12px] text-ink-soft">
        {totals.finished} of {totals.students} finished the post-quiz. Credit updates as classmates finish.
      </p>
    </section>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-sm bg-paper px-1 py-2">
      <p className="font-mono text-[22px] font-semibold leading-none">{value}</p>
      <p className="mt-1 text-[12px] leading-tight text-ink-soft">{label}</p>
    </div>
  );
}

function ContributorRow({ c, rank }: { c: Contributor; rank: number }) {
  return (
    <li className={`flex items-center gap-3 px-4 py-2.5 ${c.isYou ? "bg-pencil/10" : ""}`}>
      <span className="w-5 shrink-0 text-right font-mono text-[13px] text-ink-soft">{rank}</span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-1.5 text-[15px]">
          <span className="truncate font-medium">{c.name}</span>
          {c.isYou && <span className="text-[12px] text-ink-soft">(you)</span>}
          {c.isAI && <span className="text-[11px] text-ink-soft">AI</span>}
          <LevelBadge level={c.level} />
        </p>
        <p className="text-[12px] text-ink-soft">
          {plural(c.shared, "explanation")} · helped {c.helped}
        </p>
      </div>
      <span className={`shrink-0 font-mono text-[15px] ${c.credit > 0 ? "font-semibold text-pass" : "text-ink-soft"}`}>
        {c.credit > 0 ? `+${c.credit}` : "0"}
      </span>
    </li>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, RotateCcw, X } from "lucide-react";
import { MathText } from "@/components/ui/MathText";
import type { SkillQuestion } from "@/lib/practice";

// This skill's pre-quiz questions, folded under the step.
//  Learn: practice. Tap an answer, see if it's right and what the answer is; try again.
//  Explain: the questions with the answer marked, as a reference while writing.

const LETTERS = ["A", "B", "C", "D"];

export function SkillQuestions({
  studentId,
  skillId,
  mode,
}: {
  studentId: string;
  skillId: string;
  mode: "learn" | "explain";
}) {
  const [questions, setQuestions] = useState<SkillQuestion[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/practice?studentId=${encodeURIComponent(studentId)}&skillId=${encodeURIComponent(skillId)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled) setQuestions(d?.questions ?? []);
      })
      .catch(() => {
        if (!cancelled) setQuestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, skillId]);

  if (!questions || questions.length === 0) return null;
  const learn = mode === "learn";

  return (
    <details className="group mt-8 rounded-[6px] border border-rule bg-card">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block text-[16px] font-medium">
            {learn ? "Practice questions" : "Questions on this skill"}
          </span>
          <span className="block text-[13px] text-ink-soft">
            {learn
              ? `${questions.length} from the pre-quiz. Try them after reading.`
              : `${questions.length} from the pre-quiz, answers marked.`}
          </span>
        </span>
        <ChevronDown
          size={18}
          strokeWidth={1.75}
          className="shrink-0 text-ink-soft transition-transform duration-150 group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <ol className="divide-y divide-rule border-t border-rule">
        {questions.map((q, i) =>
          learn ? <PracticeItem key={q.id} q={q} n={i + 1} /> : <AnswerItem key={q.id} q={q} n={i + 1} />,
        )}
      </ol>
    </details>
  );
}

function pickNote(pick: number | null) {
  if (pick === null) return null;
  return pick === -1 ? "On the pre-quiz you said I don't know." : `On the pre-quiz you picked ${LETTERS[pick]}.`;
}

function PracticeItem({ q, n }: { q: SkillQuestion; n: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null;
  const right = picked === q.answerIndex;

  return (
    <li className="px-4 py-4">
      <p className="font-mono text-[12px] text-ink-soft">Q{n}</p>
      <p className="mt-1 text-[16px] leading-relaxed">
        <MathText text={q.prompt} />
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {q.choices.map((c, ci) => {
          const isAnswer = answered && ci === q.answerIndex;
          const isWrongPick = answered && ci === picked && !right;
          return (
            <button
              key={ci}
              type="button"
              disabled={answered}
              onClick={() => setPicked(ci)}
              className={`flex min-h-11 items-center gap-3 rounded-[6px] border px-3 py-2 text-left text-[15px] transition-colors duration-150 ${
                isAnswer
                  ? "border-pass bg-pass/10"
                  : isWrongPick
                    ? "border-redpen bg-redpen/5"
                    : answered
                      ? "border-rule text-ink-soft"
                      : "border-rule hover:border-ink-soft"
              }`}
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-rule font-mono text-[12px]">
                {LETTERS[ci]}
              </span>
              <MathText text={c} />
              {isAnswer && <Check size={16} strokeWidth={2.5} className="ml-auto shrink-0 text-pass" aria-label="Right answer" />}
              {isWrongPick && <X size={16} strokeWidth={2.5} className="ml-auto shrink-0 text-redpen" aria-label="Your pick" />}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2" aria-live="polite">
          <p className={`text-[14px] ${right ? "text-pass" : "text-redpen"}`}>
            {right ? "Right!" : `Not quite. The answer is ${LETTERS[q.answerIndex]}.`}{" "}
            <span className="text-ink-soft">{pickNote(q.yourPick)}</span>
          </p>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="inline-flex items-center gap-1 text-[14px] text-ink-soft underline underline-offset-4"
          >
            <RotateCcw size={14} strokeWidth={1.75} aria-hidden />
            Try again
          </button>
        </div>
      )}
    </li>
  );
}

function AnswerItem({ q, n }: { q: SkillQuestion; n: number }) {
  return (
    <li className="px-4 py-4">
      <p className="font-mono text-[12px] text-ink-soft">Q{n}</p>
      <p className="mt-1 text-[16px] leading-relaxed">
        <MathText text={q.prompt} />
      </p>
      <ul className="mt-2 flex flex-col gap-1">
        {q.choices.map((c, ci) => {
          const isAnswer = ci === q.answerIndex;
          return (
            <li key={ci} className={`flex items-baseline gap-3 text-[15px] ${isAnswer ? "font-medium text-pass" : "text-ink-soft"}`}>
              <span className="w-4 shrink-0 font-mono text-[13px]">{LETTERS[ci]}</span>
              <MathText text={c} />
              {isAnswer && <span className="ml-auto shrink-0 text-[12px]">Answer</span>}
            </li>
          );
        })}
      </ul>
      {q.yourPick !== null && <p className="mt-2 text-[13px] text-ink-soft">{pickNote(q.yourPick)}</p>}
    </li>
  );
}

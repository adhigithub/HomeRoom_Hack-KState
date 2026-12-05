"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MathText } from "@/components/ui/MathText";
import { Wordmark } from "@/components/ui/Wordmark";
import { useStudentSession } from "@/lib/studentSession";

type Mission = { title: string; whoItHelps: string; whyItMatters: string; whyItMattersToYou?: string };

// Staged reveal, like the teacher writing on the board: the title is "written" in chalk,
// then each line rises in. CSS only (.chalk-write / .rise in globals.css); no motion
// for students who ask for reduced motion.
const STEP_MS = 450;
const TITLE_MS = 900;

export function MissionIntro({
  unitId,
  topic,
  mission,
  skills,
}: {
  unitId: string;
  topic: string;
  mission: Mission;
  skills: string[];
}) {
  const router = useRouter();
  const session = useStudentSession();
  const studentId = session && session.unitId === unitId ? session.studentId : null;
  const [preDone, setPreDone] = useState(false);

  // If they've already taken the pre-quiz, the button goes back to their path instead.
  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetch(`/api/path?studentId=${studentId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => !cancelled && p && setPreDone(Boolean(p.preDone)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const rows = [
    { label: "Who it helps", text: mission.whoItHelps },
    { label: "Why it matters", text: mission.whyItMatters },
    ...(mission.whyItMattersToYou ? [{ label: "Why it matters to you", text: mission.whyItMattersToYou }] : []),
  ].filter((r) => r.text);

  // Delay for the n-th thing after the title.
  const at = (n: number) => ({ animationDelay: `${TITLE_MS + n * STEP_MS}ms` });
  const skillsAt = rows.length;
  const buttonAt = rows.length + 1;

  function accept() {
    // Record "I understand" for the teacher's PBM tracker (Vision). Don't wait on it.
    if (studentId) {
      fetch("/api/mission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId }),
        keepalive: true,
      }).catch(() => {});
    }
    router.push(preDone ? `/learn/${unitId}` : "/quiz/pre");
  }

  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col px-5 py-6">
      <header className="flex items-baseline justify-between gap-3 border-b border-chalk/20 pb-3">
        <Wordmark className="text-[20px]" />
        <span className="truncate text-[13px] text-chalk/70">{topic}</span>
      </header>

      <p className="rise mt-10 text-[12px] uppercase tracking-[0.08em] text-chalk/70">Your mission</p>
      <h1 className="chalk-write mt-2 font-display text-[34px] font-semibold leading-tight">
        {mission.title}
      </h1>

      <dl className="mt-8 flex flex-col gap-6">
        {rows.map((r, i) => (
          <div key={r.label} className="rise" style={at(i)}>
            <dt className="text-[12px] uppercase tracking-[0.08em] text-chalk/70">{r.label}</dt>
            <dd className="mt-1.5 max-w-[60ch] text-[17px] leading-relaxed">
              <MathText text={r.text} />
            </dd>
          </div>
        ))}
      </dl>

      {skills.length > 0 && (
        <section className="rise mt-8 border-t border-chalk/20 pt-6" style={at(skillsAt)}>
          <p className="text-[12px] uppercase tracking-[0.08em] text-chalk/70">What you&apos;ll learn</p>
          <ol className="mt-3 flex flex-col gap-2">
            {skills.map((s, i) => (
              <li key={s} className="flex items-baseline gap-3 text-[16px]">
                <span className="font-mono text-[13px] text-chalk/60">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="rise mt-auto pt-10" style={at(buttonAt)}>
        <button
          type="button"
          onClick={accept}
          className="flex h-12 w-full items-center justify-center rounded-sm bg-chalk text-[16px] font-medium text-board"
        >
          {preDone ? "I understand. Back to my path" : "I understand. Start the pre-quiz"}
        </button>
        {!preDone && (
          <p className="mt-2 text-center text-[13px] text-chalk/70">
            5 questions. Not graded. It shows where you&apos;re starting.
          </p>
        )}
      </div>
    </main>
  );
}

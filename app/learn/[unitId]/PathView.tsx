"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { MathText } from "@/components/ui/MathText";
import { StudentHeader } from "@/components/ui/StudentHeader";
import { useHydrated } from "@/lib/useHydrated";
import { useStudentSession } from "@/lib/studentSession";

type PathSkill = {
  id: string;
  name: string;
  pre: { correct: number; total: number } | null;
  mode: "learn" | "explain";
  done: boolean;
};
type StudentPath = {
  studentName: string;
  preDone: boolean;
  postDone: boolean;
  skills: PathSkill[];
  isMentor: boolean;
  nextMission: string | null;
};
type Mission = { title: string; whyItMattersToYou?: string; whyItMatters: string };

const primary =
  "flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk";
const secondary =
  "flex h-12 w-full items-center justify-center rounded-sm border border-rule bg-card text-[16px] font-medium text-ink";

export function PathView({ unitId, topic, mission }: { unitId: string; topic: string; mission: Mission }) {
  const hydrated = useHydrated();
  const session = useStudentSession();
  const studentId = session && session.unitId === unitId ? session.studentId : null;
  const [path, setPath] = useState<StudentPath | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    fetch(`/api/path?studentId=${studentId}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Couldn't load your path.");
        if (!cancelled) setPath(data);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const header = <StudentHeader unitName={topic} studentName={session?.name} />;
  if (!hydrated) return header;

  if (!studentId) {
    return (
      <>
        {header}
        <main className="mx-auto w-full max-w-[480px] px-4 py-8">
          <h1 className="font-display text-[28px] font-semibold leading-tight">Join your class first</h1>
          <Link href="/join" className={`${primary} mt-6`}>
            Join the class
          </Link>
        </main>
      </>
    );
  }

  const allDone = path?.skills.length ? path.skills.every((s) => s.done) : false;

  return (
    <>
      {header}
      <main className="mx-auto w-full max-w-[480px] px-4 py-6">
        {/* Earned decision right: a Mentor picks the class's next mission. */}
        {path?.isMentor && (
          <Link
            href={`/mentor/${unitId}`}
            className="mb-6 block rounded border border-pencil bg-board p-4 text-chalk"
          >
            <span className="inline-block rounded-sm border border-pencil bg-pencil/15 px-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-pencil">
              Mentor
            </span>
            <span className="mt-2 block font-display text-[22px] font-semibold leading-tight">
              {path.nextMission ? "You picked the next mission" : "You earned it. Pick your class's next mission."}
            </span>
            <span className="mt-1 flex items-center gap-1 text-[15px] text-chalk/80">
              {path.nextMission ?? "Choose from 3 missions"}
              <ChevronRight size={18} strokeWidth={1.5} aria-hidden />
            </span>
          </Link>
        )}

        {/* Vision: every unit starts from the mission. */}
        <section className="rounded border border-rule border-l-4 border-l-board bg-card p-4">
          <p className="label">Your mission</p>
          <h1 className="mt-1 font-display text-[24px] font-semibold leading-tight">{mission.title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
            <MathText text={mission.whyItMattersToYou || mission.whyItMatters} />
          </p>
        </section>

        <section className="mt-8">
          <p className="label">Your path</p>
          <p className="mt-1 text-[15px] text-ink-soft">
            Built from your pre-quiz. Learn what you missed. Explain what you already know.
          </p>

          {error && <p className="mt-4 text-[15px] text-redpen">{error}</p>}
          {!path && !error && <p className="mt-4 text-[15px] text-ink-soft">Loading your path…</p>}

          {path && !path.preDone && (
            <div className="mt-4 rounded border border-rule bg-card p-4">
              <p className="text-[16px]">Start with the pre-quiz. Your path is built from it.</p>
              <Link href={`/mission/${unitId}`} className={`${primary} mt-4`}>
                Start the pre-quiz
              </Link>
            </div>
          )}

          {path?.preDone && (
            <ol className="mt-4 divide-y divide-rule rounded border border-rule bg-card">
              {path.skills.map((s, i) => (
                <li key={s.id}>
                  <Link
                    href={`/learn/${unitId}/${s.id}?mode=${s.mode}`}
                    className="flex min-h-16 items-center gap-3 px-4 py-3"
                  >
                    <span className="w-4 font-mono text-[13px] text-ink-soft">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[16px] leading-snug">{s.name}</span>
                      <span className="mt-0.5 block text-[13px] text-ink-soft">
                        {s.pre ? (
                          <>
                            Pre-quiz <span className="font-mono">{s.pre.correct}/{s.pre.total}</span>
                          </>
                        ) : (
                          "Not on your pre-quiz"
                        )}
                      </span>
                    </span>
                    {s.done ? (
                      <span className="flex items-center gap-1 text-[13px] font-medium text-pass">
                        <Check size={18} strokeWidth={1.5} aria-hidden />
                        Done
                      </span>
                    ) : (
                      <span
                        className={`rounded-sm border px-2 py-0.5 text-[12px] font-medium uppercase tracking-[0.08em] ${
                          s.mode === "explain" ? "border-ink text-ink" : "border-rule text-ink-soft"
                        }`}
                      >
                        {s.mode}
                      </span>
                    )}
                    <ChevronRight size={18} strokeWidth={1.5} className="text-ink-soft" aria-hidden />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>

        {path?.preDone && (
          <section className="mt-8">
            {path.postDone ? (
              <Link href="/quiz/post" className={secondary}>
                See your post-quiz results
              </Link>
            ) : (
              <>
                <Link href="/quiz/post" className={allDone ? primary : secondary}>
                  Take the post-quiz
                </Link>
                <p className="mt-2 text-center text-[13px] text-ink-soft">
                  {allDone
                    ? "Your path is done. See how much you improved."
                    : "Finish your path first for the best result."}
                </p>
              </>
            )}
          </section>
        )}
      </main>
    </>
  );
}

"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { ExplanationCard } from "@/components/ui/ExplanationCard";
import { ExplanationComposer, type PostResult } from "@/components/ui/ExplanationComposer";
import { SkillTabs } from "@/components/ui/SkillTabs";
import { StudentHeader } from "@/components/ui/StudentHeader";
import { useStudentSession } from "@/lib/studentSession";
import { useExplanations } from "@/lib/useExplanations";

type Skill = { id: string; name: string };

const useHydrated = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

export function StudentBoard({ unitId, topic, skills }: { unitId: string; topic: string; skills: Skill[] }) {
  const hydrated = useHydrated();
  const session = useStudentSession();
  const studentId = session && session.unitId === unitId ? session.studentId : null;

  const [skillId, setSkillId] = useState<string | null>(skills[0]?.id ?? null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [challenging, setChallenging] = useState<{ id: string; authorName: string } | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const { items, error, refresh } = useExplanations(
    skillId,
    studentId ? `studentId=${studentId}&pbm=on` : null,
  );
  const skill = skills.find((s) => s.id === skillId) ?? null;

  const header = <StudentHeader unitName={topic} studentName={session?.name} />;
  if (!hydrated) return header;

  if (!studentId) {
    return (
      <>
        {header}
        <main className="mx-auto w-full max-w-[480px] px-4 py-8">
          <h1 className="font-display text-[28px] font-semibold leading-tight">Join your class first</h1>
          <p className="mt-2 text-[16px] text-ink-soft">Scan the code on the board, or enter it here.</p>
          <Link
            href="/join"
            className="mt-6 flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk"
          >
            Join the class
          </Link>
        </main>
      </>
    );
  }

  function open(id: string) {
    if (opened.has(id)) return;
    setOpened((prev) => new Set(prev).add(id));
    // Log the open. Fire and forget: reading shouldn't wait on the network.
    fetch("/api/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ explanationId: id, studentId }),
    }).catch(() => {});
  }

  function selectSkill(id: string) {
    setSkillId(id);
    setChallenging(null);
  }

  function challenge(id: string, authorName: string) {
    setChallenging({ id, authorName });
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    composerRef.current?.focus({ preventScroll: true });
  }

  async function submit(text: string, challengerOf: string | null): Promise<PostResult> {
    const res = await fetch("/api/explanations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skillId, authorStudentId: studentId, text, challengerOf: challengerOf ?? undefined }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Couldn't post. Try again.");
    refresh();
    return data as PostResult;
  }

  // Rank numbers count posted explanations only; your own pending one isn't ranked.
  const ranks = new Map<string, number>();
  for (const e of items ?? []) if (e.status !== "pending") ranks.set(e.id, ranks.size + 1);

  return (
    <>
      {header}
      <main className="mx-auto w-full max-w-[640px] px-4 py-6">
        <p className="label">Explanations</p>
        <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight">
          Learn it from a classmate
        </h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Ranked by how much they helped readers improve, not by likes.
        </p>

        <div className="mt-5">
          <SkillTabs skills={skills} selected={skillId} onSelect={selectSkill} />
        </div>

        <section className="mt-6 flex flex-col gap-4" aria-live="polite">
          {error && <p className="text-[15px] text-redpen">{error}</p>}
          {items === null && !error && <p className="text-[15px] text-ink-soft">Loading explanations…</p>}
          {items?.length === 0 && skill && (
            <p className="text-[16px] text-ink-soft">
              No explanations yet. Be the first to explain <em>{skill.name}</em>.
            </p>
          )}
          {items?.map((e) => {
            const mine = e.authorStudentId === studentId;
            return (
              <ExplanationCard
                key={e.id}
                explanation={e}
                rank={ranks.get(e.id)}
                isMine={mine}
                expanded={mine || opened.has(e.id)}
                onOpen={() => open(e.id)}
                footer={
                  !mine &&
                  e.status !== "pending" && (
                    <button
                      type="button"
                      onClick={() => challenge(e.id, e.authorName)}
                      className="min-h-9 text-[14px] font-medium text-ink underline underline-offset-4"
                    >
                      I can explain this better
                    </button>
                  )
                }
              />
            );
          })}
        </section>

        {skill && (
          <div className="mt-8">
            <ExplanationComposer
              ref={composerRef}
              skillName={skill.name}
              challenging={challenging}
              onCancelChallenge={() => setChallenging(null)}
              submit={submit}
            />
          </div>
        )}

        <section className="mt-10 border-t border-rule pt-6">
          <p className="label">Next step</p>
          <p className="mt-1 text-[15px] text-ink-soft">
            When you&apos;ve read enough to feel ready, take the post-quiz. It shows how much you improved.
          </p>
          <Link
            href="/quiz/post"
            className="mt-4 flex h-12 w-full items-center justify-center rounded-sm bg-board text-[16px] font-medium text-chalk"
          >
            Take the post-quiz
          </Link>
        </section>
      </main>
    </>
  );
}

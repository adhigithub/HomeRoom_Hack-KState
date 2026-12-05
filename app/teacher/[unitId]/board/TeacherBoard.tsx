"use client";

import Link from "next/link";
import { useState } from "react";
import { ExplanationCard } from "@/components/ui/ExplanationCard";
import { ExplanationComposer, type PostResult } from "@/components/ui/ExplanationComposer";
import { PbmSwitch } from "@/components/ui/PbmSwitch";
import { SkillTabs } from "@/components/ui/SkillTabs";
import { useExplanations, type ExplanationItem } from "@/lib/useExplanations";
import { useReorderAnimation } from "@/lib/useReorderAnimation";

type Skill = { id: string; name: string };

const actionClass = "min-h-9 text-[14px] font-medium underline underline-offset-4";

export function TeacherBoard({ unitId, skills, pbmOn }: { unitId: string; skills: Skill[]; pbmOn: boolean }) {
  const [skillId, setSkillId] = useState<string | null>(skills[0]?.id ?? null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { items, error, refresh } = useExplanations(skillId, "viewer=teacher");
  const skill = skills.find((s) => s.id === skillId) ?? null;

  const pending = items?.filter((e) => e.status === "pending") ?? [];
  const posted = items?.filter((e) => e.status !== "pending") ?? [];
  const postedRef = useReorderAnimation<HTMLDivElement>(posted.map((e) => e.id));

  async function setStatus(id: string, status: "live" | "flagged" | "hidden") {
    setActionError(null);
    const res = await fetch(`/api/explanations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        status === "flagged" ? { status, reason: "Your teacher marked this as possibly incorrect." } : { status },
      ),
    });
    if (!res.ok) setActionError("Couldn't update that explanation. Try again.");
    refresh();
  }

  async function submit(text: string): Promise<PostResult> {
    const res = await fetch("/api/explanations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ skillId, authorIsTeacher: true, text }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? "Couldn't post. Try again.");
    refresh();
    return data as PostResult;
  }

  function actions(e: ExplanationItem) {
    if (e.status === "pending") {
      return (
        <>
          <button type="button" className={`${actionClass} text-pass`} onClick={() => setStatus(e.id, "live")}>
            Approve
          </button>
          <button type="button" className={`${actionClass} text-ink-soft`} onClick={() => setStatus(e.id, "hidden")}>
            Hide
          </button>
        </>
      );
    }
    return (
      <>
        {e.status === "flagged" ? (
          <button type="button" className={`${actionClass} text-ink`} onClick={() => setStatus(e.id, "live")}>
            Remove flag
          </button>
        ) : (
          <button type="button" className={`${actionClass} text-redpen`} onClick={() => setStatus(e.id, "flagged")}>
            Flag as incorrect
          </button>
        )}
        <button type="button" className={`${actionClass} text-ink-soft`} onClick={() => setStatus(e.id, "hidden")}>
          Hide
        </button>
      </>
    );
  }

  return (
    <main className="mx-auto w-full max-w-[1120px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label">Explanation board</p>
          <h1 className="mt-1 font-display text-[32px] font-semibold leading-tight">
            What the class is explaining
          </h1>
        </div>
        <div className="flex flex-col items-end gap-3">
          <PbmSwitch unitId={unitId} initialOn={pbmOn} onChange={refresh} />
          <Link href={`/teacher/${unitId}`} className="text-[15px] text-ink-soft underline underline-offset-4">
            Back to unit
          </Link>
        </div>
      </div>

      <div className="mt-6">
        <SkillTabs skills={skills} selected={skillId} onSelect={setSkillId} />
      </div>

      {(error || actionError) && <p className="mt-4 text-[15px] text-redpen">{error ?? actionError}</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-10">
          <section>
            <h2 className="label">Waiting for review · {pending.length}</h2>
            <p className="mt-1 text-[14px] text-ink-soft">
              Learners&apos; explanations stay here until you approve them. Explainers and Mentors post directly.
            </p>
            <div className="mt-4 flex flex-col gap-4">
              {items !== null && pending.length === 0 && (
                <p className="text-[15px] text-ink-soft">Nothing to review.</p>
              )}
              {pending.map((e) => (
                <ExplanationCard key={e.id} explanation={e} expanded footer={actions(e)} />
              ))}
            </div>
          </section>

          <section>
            <h2 className="label">Posted · {posted.length}</h2>
            <div ref={postedRef} className="mt-4 flex flex-col gap-4">
              {items === null && <p className="text-[15px] text-ink-soft">Loading…</p>}
              {items !== null && posted.length === 0 && skill && (
                <p className="text-[15px] text-ink-soft">
                  No explanations yet for <em>{skill.name}</em>. Post yours to get the class started.
                </p>
              )}
              {posted.map((e, i) => (
                <div key={e.id} data-flip-id={e.id}>
                  <ExplanationCard explanation={e} rank={i + 1} expanded footer={actions(e)} />
                </div>
              ))}
            </div>
          </section>
        </div>

        {skill && (
          <aside>
            <ExplanationComposer
              skillName={skill.name}
              challenging={null}
              onCancelChallenge={() => {}}
              submit={(text) => submit(text)}
              placeholder="Your explanation for the class. Students can challenge it with a better one."
            />
          </aside>
        )}
      </div>
    </main>
  );
}

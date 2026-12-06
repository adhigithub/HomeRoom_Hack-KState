"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";

// Teacher types a topic + grade → POST /api/units → go to the unit page.

export function NewUnitForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topic: form.get("topic"),
          grade: form.get("grade"),
          teacherName: form.get("teacherName") || undefined,
        }),
      });
      // A timeout or restart at the host returns an HTML error page, not JSON.
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error ?? "The server didn't answer in time. Try again in a moment.");
      }
      router.push(`/teacher/${data.unitId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't create the unit.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-[560px] flex-col gap-5">
      <Field
        id="topic"
        name="topic"
        label="Topic"
        placeholder="Arc length, Calc 2"
        hint="What the class is learning this unit."
        required
        minLength={2}
        maxLength={120}
        autoFocus
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="grade" name="grade" label="Grade or course level" placeholder="College" required maxLength={40} />
        <Field id="teacherName" name="teacherName" label="Your name" placeholder="Ms. Rivera" maxLength={60} />
      </div>

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Writing your mission…" : "Create unit"}
        </Button>
        {pending && (
          <p className="text-[13px] text-ink-soft" aria-live="polite">
            Writing a mission, 3 skills and two quizzes. This takes about 15 seconds.
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="border-l-4 border-redpen pl-3 text-[15px] text-redpen">
          {error}
        </p>
      )}
    </form>
  );
}

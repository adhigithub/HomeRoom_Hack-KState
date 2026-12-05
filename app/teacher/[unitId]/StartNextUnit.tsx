"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import type { Mission } from "@/lib/units";

// Creates the next unit from the Mentor's pick: same topic and grade, the chosen mission,
// new skills and quizzes written for it.
export function StartNextUnit({
  topic,
  grade,
  teacherName,
  mission,
}: {
  topic: string;
  grade: string;
  teacherName: string;
  mission: Mission;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/units", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, grade, teacherName, mission }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the unit. Try again.");
      router.push(`/teacher/${data.unitId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't start the unit. Try again.");
      setBusy(false);
    }
  }

  return (
    <div>
      <Button onClick={start} disabled={busy}>
        {busy ? "Writing the new unit…" : "Start this unit"}
      </Button>
      {error && <p className="mt-2 text-[14px] text-redpen">{error}</p>}
    </div>
  );
}

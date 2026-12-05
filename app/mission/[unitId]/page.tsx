import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUnit } from "@/lib/units";
import { MissionIntro } from "./MissionIntro";

// Vision: the mission is written on the board before the student starts the pre-quiz.

export const metadata: Metadata = { title: "Your mission · HomeRoom" };

export default function MissionPage({ params }: PageProps<"/mission/[unitId]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-board text-chalk">
      <Suspense fallback={null}>
        <Mission params={params} />
      </Suspense>
    </div>
  );
}

async function Mission({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnit(unitId);
  if (!unit) notFound();
  return (
    <MissionIntro
      unitId={unitId}
      topic={unit.topic}
      mission={unit.mission}
      skills={unit.skills.map((s) => s.name)}
    />
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { isElevenLabsConfigured } from "@/lib/elevenlabs";
import { getUnit } from "@/lib/units";
import { SkillStep } from "./SkillStep";

// One skill, one task: /learn/<unitId>/<skillId>?mode=learn|explain

export const metadata: Metadata = { title: "Skill · HomeRoom" };

export default function SkillPage({ params, searchParams }: PageProps<"/learn/[unitId]/[skillId]">) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Suspense fallback={null}>
        <Step params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Step({
  params,
  searchParams,
}: {
  params: Promise<{ unitId: string; skillId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { unitId, skillId } = await params;
  const { mode } = await searchParams;
  const unit = await getUnit(unitId);
  const skill = unit?.skills.find((s) => s.id === skillId);
  if (!unit || !skill) notFound();

  return (
    <SkillStep
      unitId={unitId}
      topic={unit.topic}
      missionTitle={unit.mission.title}
      skill={skill}
      initialMode={mode === "explain" ? "explain" : "learn"}
      voiceEnabled={isElevenLabsConfigured()}
    />
  );
}

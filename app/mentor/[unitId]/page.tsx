import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUnit } from "@/lib/units";
import { MentorPick } from "./MentorPick";

// Mentor picks the next mission: same chalkboard as the mission screen (Vision),
// reached only by earning Mentor (Comparative Advantage: decision rights are earned).

export const metadata: Metadata = { title: "Pick the next mission · HomeRoom" };

export default function MentorPage({ params }: PageProps<"/mentor/[unitId]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-board text-chalk">
      <Suspense fallback={null}>
        <Mentor params={params} />
      </Suspense>
    </div>
  );
}

async function Mentor({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnit(unitId);
  if (!unit) notFound();
  return <MentorPick unitId={unitId} topic={unit.topic} />;
}

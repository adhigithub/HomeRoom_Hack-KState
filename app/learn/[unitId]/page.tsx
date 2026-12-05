import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUnit } from "@/lib/units";
import { PathView } from "./PathView";

// Student "Your path": /learn/<unitId>. Mission at the top, one row per skill.

export const metadata: Metadata = { title: "Your path · HomeRoom" };

export default function LearnPage({ params }: PageProps<"/learn/[unitId]">) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Suspense fallback={null}>
        <Path params={params} />
      </Suspense>
    </div>
  );
}

async function Path({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnit(unitId);
  if (!unit) notFound();
  return <PathView unitId={unitId} topic={unit.topic} mission={unit.mission} />;
}

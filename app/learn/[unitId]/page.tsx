import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getUnitSkills } from "@/lib/explanations";
import { StudentBoard } from "./StudentBoard";

// Student explanation board (step 4): /learn/<unitId>

export const metadata: Metadata = { title: "Explanations · HomeRoom" };

export default function LearnPage({ params }: PageProps<"/learn/[unitId]">) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Suspense fallback={null}>
        <Board params={params} />
      </Suspense>
    </div>
  );
}

async function Board({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnitSkills(unitId);
  if (!unit) notFound();
  return <StudentBoard unitId={unitId} topic={unit.topic} skills={unit.skills} />;
}

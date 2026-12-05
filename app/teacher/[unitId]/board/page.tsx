import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TeacherHeader } from "@/components/ui/TeacherHeader";
import { query } from "@/lib/db";
import { getUnitSkills } from "@/lib/explanations";
import { TeacherBoard } from "./TeacherBoard";

// Teacher view of the explanation board: review queue, flags, the teacher's own explanation.

export const metadata: Metadata = { title: "Explanation board · HomeRoom" };

export default function TeacherBoardPage({ params }: PageProps<"/teacher/[unitId]/board">) {
  return (
    <Suspense fallback={<TeacherHeader />}>
      <Board params={params} />
    </Suspense>
  );
}

async function Board({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnitSkills(unitId);
  if (!unit) notFound();
  const [row] = await query<{ join_code: string; pbm_on: boolean }>(
    "SELECT join_code, pbm_on FROM units WHERE id = $1",
    [unitId],
  );

  return (
    <>
      <TeacherHeader unitName={unit.topic} joinCode={row?.join_code} />
      <TeacherBoard unitId={unitId} skills={unit.skills} pbmOn={row?.pbm_on ?? true} />
    </>
  );
}

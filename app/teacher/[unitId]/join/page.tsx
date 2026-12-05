import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { query } from "@/lib/db";
import { getPhoneOrigin } from "@/lib/publicOrigin";
import { JoinBoard } from "./JoinBoard";

// Projector screen: big join code, QR code, live roster.
export default function JoinScreenPage({ params }: PageProps<"/teacher/[unitId]/join">) {
  return (
    <main className="flex min-h-screen flex-col bg-board text-chalk">
      <Suspense fallback={<p className="p-12 text-chalk/70">Opening the board…</p>}>
        <JoinScreen params={params} />
      </Suspense>
    </main>
  );
}

async function JoinScreen({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId: id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [unit] = await query<{ id: string; topic: string; join_code: string }>(
    "SELECT id, topic, join_code FROM units WHERE id = $1",
    [id],
  );
  if (!unit) notFound();

  const phoneOrigin = await getPhoneOrigin();
  return (
    <JoinBoard unitId={unit.id} topic={unit.topic} joinCode={unit.join_code} phoneOrigin={phoneOrigin} />
  );
}

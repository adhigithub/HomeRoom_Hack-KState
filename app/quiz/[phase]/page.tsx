import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { QuizRunner } from "./QuizRunner";

// Student quiz: /quiz/pre (step 3) and /quiz/post (step 5).

export const metadata: Metadata = { title: "Quiz · HomeRoom" };

export function generateStaticParams() {
  return [{ phase: "pre" }, { phase: "post" }];
}

export default function QuizPage({ params }: PageProps<"/quiz/[phase]">) {
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Suspense fallback={null}>
        <QuizForPhase params={params} />
      </Suspense>
    </div>
  );
}

async function QuizForPhase({ params }: { params: Promise<{ phase: string }> }) {
  const { phase } = await params;
  if (phase !== "pre" && phase !== "post") notFound();
  return <QuizRunner phase={phase} />;
}

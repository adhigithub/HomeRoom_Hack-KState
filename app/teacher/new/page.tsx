import type { Metadata } from "next";
import { TeacherHeader } from "@/components/ui/TeacherHeader";
import { NewUnitForm } from "./NewUnitForm";

export const metadata: Metadata = { title: "New unit · HomeRoom" };

export default function NewUnitPage() {
  return (
    <>
      <TeacherHeader />
      <main className="mx-auto w-full max-w-[1120px] px-6 py-12">
        <p className="label">Step 1 of 7</p>
        <h1 className="mt-1 font-display text-[36px] font-semibold leading-tight">Start a new unit</h1>
        <p className="mt-3 max-w-[60ch] text-[16px] leading-relaxed text-ink-soft">
          Name the topic. HomeRoom writes a real-world mission, picks 3 skills, and builds a
          matched pre-quiz and post-quiz. Students join with a code once it&apos;s ready.
        </p>
        <div className="mt-10">
          <NewUnitForm />
        </div>
      </main>
    </>
  );
}

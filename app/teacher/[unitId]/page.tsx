import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronDown } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { MathText } from "@/components/ui/MathText";
import { LiveRefresh } from "@/components/ui/LiveRefresh";
import { MissionCard } from "@/components/ui/MissionCard";
import { SolanaProof } from "@/components/ui/SolanaProof";
import { TeacherHeader } from "@/components/ui/TeacherHeader";
import { getPhoneOrigin } from "@/lib/publicOrigin";
import { explorerTxUrl } from "@/lib/solana";
import { getUnit, type Question, type Skill } from "@/lib/units";
import { QuestionRefs } from "./QuestionRefs";
import { JoinScreenModal } from "./join/JoinScreenModal";
import { CreditFlow } from "./CreditFlow";
import { PbmTracker } from "./PbmTracker";
import { StartNextUnit } from "./StartNextUnit";

// Teacher's unit page: mission, skills, quiz preview, link to the join screen.

export default function UnitPage({ params }: PageProps<"/teacher/[unitId]">) {
  return (
    <Suspense fallback={<UnitFallback />}>
      <UnitOverview params={params} />
    </Suspense>
  );
}

function UnitFallback() {
  return (
    <>
      <TeacherHeader />
      <main className="mx-auto w-full max-w-[1120px] px-6 py-12 text-ink-soft">Opening unit…</main>
    </>
  );
}

async function UnitOverview({ params }: { params: Promise<{ unitId: string }> }) {
  const { unitId } = await params;
  const unit = await getUnit(unitId);
  if (!unit) notFound();
  const phoneOrigin = await getPhoneOrigin();

  const skillName = new Map(unit.skills.map((s, i) => [s.id, `Skill ${i + 1}: ${s.name}`]));

  return (
    <>
      <TeacherHeader unitName={unit.topic} joinCode={unit.joinCode} />
      {/* Picks up a Mentor's choice of next mission without a manual reload. */}
      <LiveRefresh everyMs={8000} />
      <main className="mx-auto w-full max-w-[1120px] px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label">
              {unit.grade} · {unit.teacherName}
            </p>
            <h1 className="mt-1 font-display text-[36px] font-semibold leading-tight">{unit.topic}</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href={`/teacher/${unit.unitId}/results`} variant="secondary">
              Results
            </ButtonLink>
            <ButtonLink href={`/teacher/${unit.unitId}/board`} variant="secondary">
              Explanation board
            </ButtonLink>
            <JoinScreenModal
              unitId={unit.unitId}
              topic={unit.topic}
              joinCode={unit.joinCode}
              phoneOrigin={phoneOrigin}
            />
          </div>
        </div>

        <div className="mt-8">
          <MissionCard mission={unit.mission} />
        </div>

        <div className="mt-8">
          <PbmTracker unitId={unit.unitId} />
        </div>

        <div className="mt-6">
          <CreditFlow unitId={unit.unitId} />
        </div>

        <section className="mt-10">
          <h2 className="label">Skills in this unit</h2>
          <SkillList skills={unit.skills} preQuiz={unit.preQuiz} postQuiz={unit.postQuiz} />
        </section>

        {/* Collapsed by default: the questions are long. Native <details>, so it stays open across live refreshes. */}
        <details id="quiz-questions" className="group mt-10 rounded-[6px] border border-rule bg-card">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 [&::-webkit-details-marker]:hidden">
            <span>
              <span className="block text-[16px] font-medium">Quiz questions</span>
              <span className="block text-[14px] text-ink-soft">
                Pre-quiz {unit.preQuiz.length} · Post-quiz {unit.postQuiz.length} · answers marked
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-[14px] font-medium text-board">
              <span className="group-open:hidden">Show</span>
              <span className="hidden group-open:inline">Hide</span>
              <ChevronDown size={18} strokeWidth={1.75} className="transition-transform duration-200 group-open:rotate-180" aria-hidden />
            </span>
          </summary>
          <div className="grid gap-8 border-t border-rule px-5 py-5 lg:grid-cols-2">
            <QuizPreview title="Pre-quiz" phase="pre" questions={unit.preQuiz} skillName={skillName} />
            <QuizPreview title="Post-quiz" phase="post" questions={unit.postQuiz} skillName={skillName} />
          </div>
        </details>

        {unit.alternatives.length > 0 && (
          <section className="mt-12">
            <h2 className="label">Next missions a Mentor can pick</h2>
            <p className="mt-1 max-w-[68ch] text-[15px] text-ink-soft">
              {unit.nextMission
                ? `${unit.nextMission.pickedBy ?? "A Mentor"} earned Mentor by helping classmates improve, and picked the class's next mission.`
                : "At the end of the unit, a student who reaches Mentor chooses one of these for the next unit."}
            </p>
            <div className="mt-4 grid gap-4 md:grid-cols-3">
              {unit.alternatives.map((alt, i) => {
                const picked = unit.nextMission?.index === i;
                return (
                  <div key={alt.title}>
                    <div className={picked ? "mentor-glow" : ""}>
                      <MissionCard
                        mission={alt}
                        eyebrow={picked ? `Picked by ${unit.nextMission!.pickedBy ?? "a Mentor"} (Mentor)` : "Option"}
                        compact
                      />
                    </div>
                    {picked && (
                      <div className="mt-4">
                        {unit.nextMission!.tx && (
                          <div className="mb-3">
                            <SolanaProof url={explorerTxUrl(unit.nextMission!.tx)} />
                          </div>
                        )}
                        <StartNextUnit
                          topic={unit.topic}
                          grade={unit.grade}
                          teacherName={unit.teacherName}
                          mission={alt}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </>
  );
}

// Each skill lists the quiz questions that test it (Q numbers match the quiz preview below).
function SkillList({ skills, preQuiz, postQuiz }: { skills: Skill[]; preQuiz: Question[]; postQuiz: Question[] }) {
  const numbersFor = (quiz: Question[], skillId: string) =>
    quiz.flatMap((q, i) => (q.skillId === skillId ? [i + 1] : []));
  return (
    <ol className="mt-3 divide-y divide-rule rounded-[6px] border border-rule bg-card">
      {skills.map((s, i) => {
        const pre = numbersFor(preQuiz, s.id);
        const post = numbersFor(postQuiz, s.id);
        return (
          <li key={s.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5 px-4 py-3">
            <span className="w-5 font-mono text-[13px] text-ink-soft">{i + 1}</span>
            <span className="min-w-0 flex-1 text-[16px]">{s.name}</span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-soft">
              <QuestionRefs label="Pre-quiz" phase="pre" numbers={pre} />
              <QuestionRefs label="Post-quiz" phase="post" numbers={post} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const LETTERS = ["A", "B", "C", "D"];

function QuizPreview({
  title,
  phase,
  questions,
  skillName,
}: {
  title: string;
  phase: "pre" | "post";
  questions: Question[];
  skillName: Map<string, string>;
}) {
  return (
    <div>
      <h2 className="label">
        {title} · {questions.length} questions
      </h2>
      <ol className="mt-3 flex flex-col gap-3">
        {questions.map((q, i) => (
          <li key={q.id} id={`${phase}-q${i + 1}`} className="scroll-mt-6 rounded-[6px] border border-rule bg-card p-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-mono text-[13px] text-ink-soft">Q{i + 1}</span>
              <span className="text-right text-[12px] text-ink-soft">{skillName.get(q.skillId)}</span>
            </div>
            <p className="mt-2 max-w-[68ch] text-[15px] leading-relaxed">
              <MathText text={q.prompt} />
            </p>
            <ul className="mt-3 flex flex-col gap-1.5">
              {q.choices.map((c, ci) => {
                const correct = ci === q.answerIndex;
                return (
                  <li
                    key={ci}
                    className={`flex items-baseline gap-3 text-[15px] ${correct ? "text-pass" : "text-ink"}`}
                  >
                    <span className="w-4 font-mono text-[13px]">{LETTERS[ci]}</span>
                    <MathText text={c} />
                    {correct && <span className="ml-auto text-[12px] font-medium">Answer</span>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

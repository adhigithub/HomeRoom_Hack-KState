import { MathText } from "./MathText";

// Mission card (§15.6): card with a 4px board left border, Fraunces title,
// "Who it helps" / "Why it matters" / "Why it matters to you" as labeled rows. No illustration.

type Mission = { title: string; whoItHelps: string; whyItMatters: string; whyItMattersToYou?: string };

export function MissionCard({
  mission,
  eyebrow = "Mission",
  compact = false,
}: {
  mission: Mission;
  eyebrow?: string;
  compact?: boolean;
}) {
  return (
    <article
      className={`rounded-[6px] border border-rule border-l-4 border-l-board bg-card ${compact ? "p-4" : "p-6"}`}
    >
      <p className="label">{eyebrow}</p>
      <h2
        className={`mt-1 font-display font-semibold leading-tight text-ink ${compact ? "text-[20px]" : "text-[32px]"}`}
      >
        {mission.title}
      </h2>
      <dl className={`grid gap-3 ${compact ? "mt-3" : "mt-5"} sm:grid-cols-[140px_1fr]`}>
        <dt className="label pt-0.5">Who it helps</dt>
        <dd className="max-w-[68ch] text-[15px] leading-relaxed">
          <MathText text={mission.whoItHelps} />
        </dd>
        <dt className="label pt-0.5">Why it matters</dt>
        <dd className="max-w-[68ch] text-[15px] leading-relaxed">
          <MathText text={mission.whyItMatters} />
        </dd>
        {mission.whyItMattersToYou && (
          <>
            <dt className="label pt-0.5">Why it matters to you</dt>
            <dd className="max-w-[68ch] text-[15px] leading-relaxed">
              <MathText text={mission.whyItMattersToYou} />
            </dd>
          </>
        )}
      </dl>
    </article>
  );
}

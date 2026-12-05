import { LevelBadge, type Level } from "./LevelBadge";
import { MathText } from "./MathText";

// Explanation card (§15.6): rank in mono at the left margin like a gradebook row,
// square initials, name + level, text (max 68ch), footer row of actions.
// Flagged = redpen left border + reason. Pending = "waiting for teacher" note.

export type ExplanationView = {
  id: string;
  authorName: string;
  authorIsTeacher: boolean;
  authorLevel: Level | null;
  text: string;
  status: "pending" | "live" | "flagged" | "hidden";
  checkStatus: "ok" | "possible_error";
  checkReason: string | null;
  challengerOfAuthor: string | null;
  readers: number;
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function ExplanationCard({
  explanation: e,
  rank,
  expanded,
  isMine = false,
  onOpen,
  footer,
}: {
  explanation: ExplanationView;
  rank?: number;
  expanded: boolean;
  isMine?: boolean;
  /** Called when a collapsed card is opened (logs a view). */
  onOpen?: () => void;
  footer?: React.ReactNode;
}) {
  const flagged = e.status === "flagged";
  const pending = e.status === "pending";

  return (
    <article className="flex gap-3">
      <div className="w-6 shrink-0 pt-4 text-right font-mono text-[15px] text-ink-soft">
        {rank ?? ""}
      </div>
      <div
        className={`min-w-0 flex-1 rounded border border-rule bg-card ${
          flagged ? "border-l-4 border-l-redpen" : ""
        }`}
      >
        <header className="flex items-center gap-3 px-4 pt-4">
          <span
            aria-hidden
            className={`flex size-8 shrink-0 items-center justify-center rounded-sm font-mono text-[13px] font-medium ${
              e.authorIsTeacher ? "bg-board text-chalk" : "bg-paper text-ink"
            }`}
          >
            {e.authorIsTeacher ? "T" : initials(e.authorName)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-medium">
              <span className="truncate">
                {e.authorName}
                {isMine && <span className="font-normal text-ink-soft"> (you)</span>}
              </span>
              {e.authorLevel && <LevelBadge level={e.authorLevel} />}
            </p>
            {e.challengerOfAuthor && (
              <p className="text-[13px] text-ink-soft">
                Challenges {e.challengerOfAuthor}&apos;s explanation
              </p>
            )}
          </div>
        </header>

        {flagged && (
          <p className="mx-4 mt-3 text-[13px] text-redpen">
            Flagged{e.checkReason ? `: ${e.checkReason}` : " by your teacher"}
          </p>
        )}
        {!flagged && e.checkStatus === "possible_error" && e.checkReason && (
          <p className="mx-4 mt-3 text-[13px] text-redpen">Possible error: {e.checkReason}</p>
        )}
        {pending && (
          <p className="mx-4 mt-3 text-[13px] text-ink-soft">Waiting for teacher review</p>
        )}

        {expanded ? (
          <p className="mx-4 mt-3 max-w-[68ch] whitespace-pre-line text-[16px] leading-relaxed">
            <MathText text={e.text} />
          </p>
        ) : (
          <button
            type="button"
            onClick={onOpen}
            className="mx-4 mt-3 block max-w-[68ch] text-left text-[16px] leading-relaxed"
            aria-label={`Read ${e.authorName}'s explanation`}
          >
            <span className="line-clamp-2 text-ink">
              <MathText text={e.text} />
            </span>
            <span className="mt-1 inline-block text-[14px] font-medium text-board underline underline-offset-4">
              Read
            </span>
          </button>
        )}

        <footer className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-rule px-4 py-2.5">
          {footer}
          <span className="ml-auto font-mono text-[13px] text-ink-soft">
            {e.readers} {e.readers === 1 ? "reader" : "readers"}
          </span>
        </footer>
      </div>
    </article>
  );
}

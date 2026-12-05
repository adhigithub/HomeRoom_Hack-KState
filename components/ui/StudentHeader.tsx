import { Wordmark } from "./Wordmark";

// Student header (§15.6): thin paper bar with unit name + the student's display name.

export function StudentHeader({ unitName, studentName }: { unitName?: string; studentName?: string }) {
  return (
    <header className="border-b border-rule px-4 py-3">
      <div className="mx-auto flex max-w-[480px] items-baseline gap-3">
        <Wordmark className="text-[20px]" />
        {unitName && <span className="truncate text-[13px] text-ink-soft">{unitName}</span>}
        {studentName && (
          <span className="ml-auto shrink-0 text-[13px] font-medium text-ink">{studentName}</span>
        )}
      </div>
    </header>
  );
}

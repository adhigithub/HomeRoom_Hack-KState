import Link from "next/link";
import { APP_NAME } from "@/lib/config";

// Teacher header (§15.6): solid board bar, Fraunces wordmark, unit name, join code chip.

export function TeacherHeader({ unitName, joinCode }: { unitName?: string; joinCode?: string }) {
  return (
    <header className="bg-board text-chalk">
      <div className="mx-auto flex min-h-14 max-w-[1120px] items-center gap-4 px-6">
        <Link href="/teacher/new" className="font-display text-[22px] font-semibold">
          {APP_NAME}
        </Link>
        {unitName && (
          <span className="truncate border-l border-chalk/25 pl-4 text-[15px] text-chalk/85">
            {unitName}
          </span>
        )}
        {joinCode && (
          <span className="ml-auto shrink-0 rounded-sm border border-chalk/35 px-2.5 py-1 text-[13px]">
            <span className="mr-2 uppercase tracking-[0.08em] text-chalk/70">Join code</span>
            <span className="font-mono font-medium tracking-[0.12em]">{joinCode}</span>
          </span>
        )}
      </div>
    </header>
  );
}

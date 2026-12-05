import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { APP_NAME } from "@/lib/config";

// Home: two doors. Teachers create a unit; students join one (the QR code skips this page).

const doors = [
  {
    href: "/teacher/new",
    who: "Teacher",
    title: "Create a unit",
    text: "Type a topic. HomeRoom writes the mission, the skills and both quizzes, then gives you a QR code for the class.",
    primary: true,
  },
  {
    href: "/join",
    who: "Student",
    title: "Join a class",
    text: "Enter the join code on the board and your name. No account needed.",
    primary: false,
  },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col">
      <section className="bg-board text-chalk">
        <div className="mx-auto w-full max-w-[1120px] px-6 py-16">
          <h1 className="font-display text-[48px] font-semibold leading-tight">{APP_NAME}</h1>
          <p className="mt-3 max-w-[56ch] text-[20px] leading-relaxed text-chalk/90">
            You don&apos;t get credit for being popular. You get credit for actually helping someone learn.
          </p>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-[1120px] gap-4 px-6 py-10 md:grid-cols-2">
        {doors.map((d) => (
          <Link
            key={d.href}
            href={d.href}
            className={`group flex flex-col rounded-[6px] border p-6 transition-colors duration-150 ${
              d.primary ? "border-board bg-card hover:bg-paper" : "border-rule bg-card hover:border-ink-soft"
            }`}
          >
            <span className="label">{d.who}</span>
            <span className="mt-2 flex items-center gap-2 font-display text-[28px] font-semibold">
              {d.title}
              <ArrowRight size={22} strokeWidth={1.5} className="transition-transform duration-150 group-hover:translate-x-1" aria-hidden />
            </span>
            <span className="mt-2 max-w-[48ch] text-[16px] text-ink-soft">{d.text}</span>
          </Link>
        ))}
      </section>
    </main>
  );
}

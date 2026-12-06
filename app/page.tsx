import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LogoMark } from "@/components/ui/LogoMark";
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
      {/* Welcome screen: the logo, the name and one button down to the two doors. */}
      <section className="flex min-h-svh flex-col items-center justify-center bg-board px-6 py-16 text-center text-chalk">
        <LogoMark size={128} className="pop-in rounded-[30px] ring-1 ring-chalk/25" />
        <h1 className="rise mt-8 font-display text-[clamp(48px,9vw,80px)] font-semibold leading-none tracking-[-0.02em]">
          {APP_NAME}
        </h1>
        <p
          className="rise mt-4 max-w-[44ch] text-[18px] leading-relaxed text-chalk/85 sm:text-[20px]"
          style={{ animationDelay: "120ms" }}
        >
          You get credit for actually helping someone learn.
        </p>
        <a
          href="#get-started"
          className="rise mt-10 inline-flex min-h-12 items-center gap-2 rounded-sm bg-chalk px-6 text-[17px] font-semibold text-board transition-colors duration-150 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-pencil"
          style={{ animationDelay: "240ms" }}
        >
          Get started
          <ArrowRight size={20} strokeWidth={2} aria-hidden />
        </a>
      </section>

      <section
        id="get-started"
        className="mx-auto grid w-full max-w-[1120px] scroll-mt-6 gap-4 px-6 py-10 md:grid-cols-2"
      >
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

import { APP_NAME } from "@/lib/config";

// Placeholder home page. Doubles as a visual check of tokens and fonts.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-[1120px] px-4 py-12">
      <p className="label">Setup check</p>
      <h1 className="mt-2 font-display text-[40px] font-semibold">{APP_NAME}</h1>
      <p className="mt-2 max-w-[68ch] text-[16px] text-ink-soft">
        You don&apos;t get credit for being popular. You get credit for
        actually helping someone learn.
      </p>

      <section className="mt-8 rounded border border-rule bg-card p-6">
        <p className="label">Join code</p>
        <p className="mt-2 font-mono text-[32px] tracking-[0.2em]">ARC123</p>
      </section>

      <section className="mt-6 rounded bg-board p-6 text-chalk">
        <p className="font-display text-[28px] font-semibold">Chalkboard</p>
        <span className="mt-3 inline-block rounded-sm border border-pencil bg-pencil/15 px-2 py-1 font-mono text-[15px]">
          +2.0 credit
        </span>
      </section>
    </main>
  );
}

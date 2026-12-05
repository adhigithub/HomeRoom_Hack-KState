/* eslint-disable @typescript-eslint/no-explicit-any -- quick test script reading loose JSON */
// End-to-end check of steps 1-6 through the real APIs (needs the dev server running).
// Run: npm run e2e:credit   (BASE_URL defaults to http://localhost:3000)
import { Client } from "pg";
const B = process.env.BASE_URL ?? "http://localhost:3000";
const post = async (p: string, body?: unknown) => { const r = await fetch(B + p, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(p + " " + r.status + " " + JSON.stringify(j)); return j; };
const db = new Client({ connectionString: process.env.DATABASE_URL });

const unit = await post("/api/units", { topic: "Arc length, Calc 2", grade: "College", teacherName: "Ms. Rivera" });
console.log("unit", unit.joinCode, "skills:", unit.skills.map((s: any) => s.name).join(" / "));
await db.connect(); const S0 = unit.skills[0].id;
const join = async (name: string) => (await post("/api/join", { joinCode: unit.joinCode, name })).studentId as string;
const [jordan, maya, alex, priya] = [await join("Jordan"), await join("Maya"), await join("Alex"), await join("Priya")];

const key = async (phase: string) => (await db.query("SELECT id, skill_id, answer_index FROM questions WHERE unit_id=$1 AND phase=$2 ORDER BY position", [unit.unitId, phase])).rows;
const pre = await key("pre"), postQ = await key("post");
// right(q) picks correct answer; wrong(q) picks another one
const ans = (qs: any[], rightIf: (q: any, i: number) => boolean) => qs.map((q, i) => ({ questionId: q.id, choiceIndex: rightIf(q, i) ? q.answer_index : (q.answer_index + 1) % 4 }));
const quiz = (studentId: string, phase: string, answers: any) => post("/api/quiz", { studentId, phase, answers });

await quiz(jordan, "pre", ans(pre, () => true));                       // 5/5
await quiz(maya, "pre", ans(pre, (q) => q.skill_id !== S0));            // wrong on skill 1
await quiz(alex, "pre", ans(pre, (q) => q.skill_id !== S0));
await quiz(priya, "pre", ans(pre, (q) => q.skill_id !== S0));

const teacherEx = await post("/api/explanations", { skillId: S0, authorIsTeacher: true, text: "Use the arc length formula: integrate sqrt(1 + f'(x)^2) from a to b." });
const jordanEx = await post("/api/explanations", { skillId: S0, authorStudentId: jordan, text: "Zoom in until the curve looks straight. Each tiny piece is the hypotenuse of a triangle with sides dx and dy." });
console.log("jordan's explanation status:", jordanEx.status);
if (jordanEx.status === "pending") await fetch(`${B}/api/explanations/${jordanEx.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "live" }) });

await post("/api/views", { explanationId: jordanEx.id, studentId: maya });
await post("/api/views", { explanationId: teacherEx.id, studentId: priya });

await quiz(jordan, "post", ans(postQ, () => true));
await quiz(maya, "post", ans(postQ, () => true));                       // big gain on skill 1
await quiz(alex, "post", ans(postQ, (q) => q.skill_id !== S0));         // no change
await quiz(priya, "post", ans(postQ, (q) => q.skill_id !== S0));        // no change

// Post-quizzes should have triggered a recompute on their own (no button pressed).
const auto = await db.query("SELECT count(*)::int n FROM credits WHERE unit_id=$1", [unit.unitId]);
console.log("auto-computed after post-quizzes:", auto.rows[0].n > 0 ? "yes" : "NO", `(${auto.rows[0].n} credit rows)`);

const names: Record<string, string> = { [jordan]: "Jordan", [maya]: "Maya", [alex]: "Alex", [priya]: "Priya" };
const exName: Record<string, string> = { [teacherEx.id]: "teacher", [jordanEx.id]: "Jordan" };
for (const mode of ["on", "off"]) {
  const r = await post(`/api/units/${unit.unitId}/credits?pbm=${mode}`);
  console.log(`\nPBM ${mode.toUpperCase()}  class avg Δ on skill 1: ${r.classAvgDelta[S0].toFixed(2)}`);
  console.log("  credits:", r.credits.map((c: any) => `${names[c.helperStudentId]} +${c.amount.toFixed(2)}${c.learnerStudentId ? " from " + names[c.learnerStudentId] : " (upvotes)"}`).join(", ") || "none");
  console.log("  skill 1 ranking:", r.rankings.filter((x: any) => x.skillId === S0).map((x: any) => `#${x.rank} ${exName[x.explanationId]} (score ${x.score.toFixed(2)})`).join(", "));
  console.log("  levels on skill 1:", r.levels.filter((l: any) => l.skillId === S0).map((l: any) => `${names[l.studentId]}=${l.level}`).join(", "));
}
const saved = await db.query("SELECT (SELECT count(*) FROM credits WHERE unit_id=$1)::int c, (SELECT count(*) FROM explanation_scores WHERE unit_id=$1)::int s, (SELECT pbm_on FROM units WHERE id=$1) p", [unit.unitId]);
console.log("\nsaved in DB:", saved.rows[0]);
console.log("UNIT_ID", unit.unitId);
await db.end();

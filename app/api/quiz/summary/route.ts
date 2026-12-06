import { connection } from "next/server";
import { getPostSummary } from "@/lib/postSummary";

// GET /api/quiz/summary?studentId= : after the post-quiz, the student's answer review and the
// class's contributions. 404 until that student has finished the post-quiz.

export async function GET(request: Request) {
  await connection();
  const studentId = new URL(request.url).searchParams.get("studentId") ?? "";
  try {
    const summary = await getPostSummary(studentId);
    if (!summary) {
      return Response.json({ error: "Finish the post-quiz to see your summary." }, { status: 404 });
    }
    return Response.json(summary);
  } catch (err) {
    console.error("[quiz-summary]", err);
    return Response.json({ error: "Couldn't load your summary. Try again." }, { status: 500 });
  }
}

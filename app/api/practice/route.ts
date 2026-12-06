import { connection } from "next/server";
import { getSkillQuestions } from "@/lib/practice";

// GET /api/practice?studentId=&skillId= : that skill's pre-quiz questions with answers,
// for the Learn (practice) and Explain screens. 404 until the student finished the pre-quiz.

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  try {
    const questions = await getSkillQuestions(
      url.searchParams.get("studentId") ?? "",
      url.searchParams.get("skillId") ?? "",
    );
    if (!questions) {
      return Response.json({ error: "Take the pre-quiz first to see these questions." }, { status: 404 });
    }
    return Response.json({ questions });
  } catch (err) {
    console.error("[practice]", err);
    return Response.json({ error: "Couldn't load the questions. Try again." }, { status: 500 });
  }
}

import type { Metadata } from "next";
import { apiGet } from "@/lib/api/server";
import { requireStudent } from "@/lib/student";
import type { MyAssessment } from "@/lib/types-b8";
import { QuizPlayer } from "@/components/assessments/quiz-player";

export const metadata: Metadata = { title: "Quiz" };

/** AS-03 … AS-06 the quiz player, full screen (no menu) so nothing pulls her away; works at 390×844. */
export default async function QuizPage({ params }: PageProps<"/assessments/[id]/quiz">) {
  await requireStudent();
  const { id } = await params;
  const r = await apiGet<MyAssessment>(`/assessments/me/${id}`);
  const title = r.ok ? r.data.title : "Quiz";
  const courseCode = r.ok ? r.data.course.code : "";
  return <QuizPlayer assessmentId={id} title={title} courseCode={courseCode} />;
}

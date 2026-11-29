import "server-only";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { TabLinks } from "@/components/ui/nav-bits";

/** Exams, timetable, exam day and absentees: one family of pages for the exam officer and the ODeL admin. */
export async function ExamTabs({ active }: { active: "exams" | "timetable" | "day" | "absentees" | "banks" | "marking" }) {
  const role = await activeRole();
  if (role !== "EXAM_OFFICER" && role !== "ODEL_ADMIN") return null;
  return (
    <TabLinks
      label="Exams"
      active={active}
      tabs={[
        { key: "banks", label: "Question banks", href: "/staff/question-banks" },
        { key: "exams", label: "Exams", href: "/staff/exams" },
        { key: "timetable", label: "Timetable", href: "/staff/exam-timetable" },
        { key: "day", label: "Exam day", href: "/staff/exam-day" },
        { key: "absentees", label: "Absentees", href: "/staff/exam-timetable?tab=absentees" },
        { key: "marking", label: "Marking", href: "/staff/marking" },
      ]}
    />
  );
}

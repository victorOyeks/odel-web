import { redirect } from "next/navigation";

/** "Video ready" bell items sent before 28 Nov 2026 point here: the course's content editor is under My courses. */
export default async function OldContentLink({ params, searchParams }: PageProps<"/staff/courses/[offeringId]/content">) {
  const { offeringId } = await params;
  const week = (await searchParams).week;
  redirect(`/staff/teaching/${offeringId}/content${typeof week === "string" ? `?week=${encodeURIComponent(week)}` : ""}`);
}

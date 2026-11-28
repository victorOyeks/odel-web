import { redirect } from "next/navigation";

/** Bell items sent before 28 Nov 2026 point here: an announcement opens on its course's Announcements tab. */
export default async function AnnouncementLink({ params }: PageProps<"/courses/[offeringId]/announcements/[announcementId]">) {
  const { offeringId } = await params;
  redirect(`/courses/${offeringId}?tab=announcements`);
}

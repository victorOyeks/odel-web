import type { Metadata } from "next";
import { CourseHeader, loadOffering } from "@/components/teach/header";
import { SettingsForm } from "@/components/teach/overview";
import { Banner } from "@/components/ui/banner";

export const metadata: Metadata = { title: "Course settings" };

/** T-08 course settings: outline and objectives. */
export default async function CourseSettings({ params }: PageProps<"/staff/teaching/[offeringId]/settings">) {
  const { offeringId } = await params;
  const l = await loadOffering(offeringId);
  if (!l.ok) return l.node;
  return (
    <>
      <CourseHeader o={l.o} tab="settings" title="Settings" />
      {l.o.canEdit ? <SettingsForm o={l.o} /> : <Banner tone="info" title="View only">Ask the course lecturer or the ODeL office to change the outline.</Banner>}
    </>
  );
}

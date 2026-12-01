import type { Metadata } from "next";
import { HelpHome } from "@/components/support/help-pages";

export const metadata: Metadata = { title: "Help" };

/** SH-01 staff help: articles shown to staff, search, and their own tickets. */
export default function StaffHelp() {
  return <HelpHome base="/staff/help" staff />;
}

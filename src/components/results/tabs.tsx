import "server-only";
import { activeRole } from "@/components/staff-b2/reg-tabs";
import { TabLinks } from "@/components/ui/nav-bits";

export type ResultsTab = "home" | "sheets" | "changes" | "broadsheet" | "summary" | "senate" | "publish" | "sync" | "audit" | "settings";

const T: Record<ResultsTab, { label: string; href: string }> = {
  home: { label: "Approvals", href: "/staff/results" },
  sheets: { label: "Result sheets", href: "/staff/results/sheets" },
  changes: { label: "Change requests", href: "/staff/results/changes" },
  broadsheet: { label: "Broadsheet", href: "/staff/results/broadsheet" },
  summary: { label: "Summary", href: "/staff/results/summary" },
  senate: { label: "Senate", href: "/staff/results/senate" },
  publish: { label: "Publish and holds", href: "/staff/results/publish" },
  sync: { label: "Portal sync", href: "/staff/results/sync" },
  audit: { label: "Audit trail", href: "/staff/results/audit" },
  settings: { label: "Approval order", href: "/staff/results/settings" },
};

/** Which Results pages each role works with, in menu order. */
export function resultsTabsFor(role: string | undefined): ResultsTab[] {
  switch (role) {
    case "LECTURER":
      return ["sheets", "changes"];
    case "HOD":
      return ["home", "sheets", "broadsheet", "changes", "audit"];
    case "DEAN":
      return ["home", "summary", "broadsheet", "sheets", "audit"];
    case "ODEL_DIRECTOR":
      return ["home", "summary", "publish", "sync", "changes", "sheets", "broadsheet", "audit"];
    case "REGISTRY":
      return ["senate", "sheets", "publish", "sync", "audit"];
    case "ODEL_ADMIN":
      return ["senate", "sheets", "publish", "sync", "audit", "settings"];
    case "MANAGEMENT":
      return ["sheets", "summary", "broadsheet", "publish", "sync", "audit"];
    default:
      return [];
  }
}

/** The Results pages as tabs under each page's title (one family of pages per role). */
export async function ResultsTabs({ active }: { active: ResultsTab }) {
  const role = await activeRole();
  const keys = resultsTabsFor(role);
  if (keys.length < 2) return null;
  return (
    <TabLinks
      label="Results"
      active={active === "sheets" && role === "LECTURER" ? "sheets" : active}
      tabs={keys.map((k) => ({ key: k, label: role === "LECTURER" && k === "sheets" ? "My result sheets" : T[k].label, href: role === "LECTURER" && k === "sheets" ? "/staff/results" : T[k].href }))}
    />
  );
}

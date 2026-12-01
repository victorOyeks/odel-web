import type { RoleCode } from "@/lib/types";
import type { IconName } from "@/components/ui/icon-names";

export interface NavItem {
  label: string;
  href: string;
  icon: IconName;
  /** Other path prefixes that belong to this item. */
  also?: string[];
  /** A number beside the label (things waiting, e.g. profile requests). */
  count?: number;
}

const ROLE_ICON: Record<RoleCode, IconName> = {
  SUPER_ADMIN: "account_balance",
  PLATFORM_SUPPORT: "support_agent",
  MANAGEMENT: "bar_chart",
  ODEL_DIRECTOR: "dashboard",
  ODEL_ADMIN: "fact_check",
  CENTRE_COORDINATOR: "location_on",
  LECTURER: "menu_book",
  FACILITATOR: "groups",
  EXAM_OFFICER: "assignment",
  INVIGILATOR: "visibility",
  HOD: "account_balance",
  DEAN: "school",
  REGISTRY: "how_to_reg",
  COUNSELLOR: "support_agent",
  STUDENT: "school",
};

export const roleIcon = (r: RoleCode): IconName => ROLE_ICON[r] ?? "person";

/** The ODeL admin's menu (D1 W-10). Only the setup checklist is built in B0. */
const ADMIN_NAV: NavItem[] = [
  { label: "Setup checklist", href: "/staff/setup", icon: "fact_check" },
  { label: "Students", href: "/staff/students", icon: "school" },
  { label: "Profile requests", href: "/staff/students/profile-requests", icon: "badge" },
  { label: "Payments", href: "/staff/payments", icon: "payments" },
  { label: "Registration", href: "/staff/registration", icon: "how_to_reg" },
  { label: "Courses", href: "/staff/courses", icon: "menu_book" },
  { label: "Course content", href: "/staff/teaching", icon: "play_circle" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Assessments", href: "/staff/assessments", icon: "quiz" },
  { label: "Question banks", href: "/staff/question-banks", icon: "quiz" },
  { label: "Exams", href: "/staff/exams", icon: "assignment", also: ["/staff/exam-timetable", "/staff/exam-day"] },
  { label: "Marking", href: "/staff/marking", icon: "grading" },
  { label: "Online exams", href: "/staff/proctoring", icon: "videocam" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
  { label: "Transcripts", href: "/staff/transcripts", icon: "description" },
  { label: "Centres", href: "/staff/centres", icon: "location_on" },
  { label: "Centre issues", href: "/staff/issues", icon: "construction" },
  { label: "Support tickets", href: "/staff/support/tickets", icon: "support_agent" },
  { label: "Help articles", href: "/staff/support/articles", icon: "article" },
  { label: "Course forums", href: "/staff/forum", icon: "forum" },
  { label: "Facilitator groups", href: "/staff/groups", icon: "groups" },
  { label: "Message templates", href: "/staff/templates", icon: "mail" },
  { label: "People & roles", href: "/staff/people", icon: "groups" },
  { label: "Academic setup", href: "/staff/academic-setup", icon: "account_tree" },
  { label: "Dashboards", href: "/staff/dashboard", icon: "dashboard" },
  { label: "Reports", href: "/staff/reports", icon: "bar_chart" },
];

/** Every other staff role gets a home page until its own screens are built. */
const HOME_NAV: NavItem[] = [{ label: "Home", href: "/staff", icon: "home" }];

/** B3: the lecturer builds their courses (T-01 … T-08). */
const LECTURER_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "My courses", href: "/staff/teaching", icon: "menu_book" },
  { label: "Course forums", href: "/staff/forum", icon: "forum" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Assessments", href: "/staff/assessments", icon: "quiz" },
  { label: "Coursework marking", href: "/staff/assessments/marking", icon: "edit_note" },
  { label: "Question banks", href: "/staff/question-banks", icon: "quiz" },
  { label: "My exams", href: "/staff/exams", icon: "assignment" },
  { label: "Online exams", href: "/staff/proctoring", icon: "videocam" },
  { label: "Marking", href: "/staff/marking", icon: "grading" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
];

/** B5: the exam officer builds banks and exams, timetables them and follows exam day and marking. */
const EXAM_OFFICER_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "Question banks", href: "/staff/question-banks", icon: "quiz" },
  { label: "Exams", href: "/staff/exams", icon: "assignment" },
  { label: "Exam timetable", href: "/staff/exam-timetable", icon: "calendar_today" },
  { label: "Exam day", href: "/staff/exam-day", icon: "monitor_heart" },
  { label: "Online exams", href: "/staff/proctoring", icon: "videocam" },
  { label: "Marking", href: "/staff/marking", icon: "grading" },
  { label: "Room timetable", href: "/staff/centre/timetable", icon: "meeting_room" },
  { label: "Centre issues", href: "/staff/issues", icon: "construction" },
];

/** B5: the invigilator runs the exam-day console at her centre. */
const INVIGILATOR_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "Exam day", href: "/staff/exam-day", icon: "monitor_heart" },
];

/** B2: the coordinator decides requests and sees registrations at their centres (A-03, A-07). */
const COORDINATOR_NAV: NavItem[] = [
  { label: "Dashboard", href: "/staff/centre", icon: "dashboard" },
  { label: "Students", href: "/staff/centre/students", icon: "school" },
  { label: "In person", href: "/staff/centre/sessions", icon: "event" },
  { label: "Room timetable", href: "/staff/centre/timetable", icon: "calendar_today" },
  { label: "Centre issues", href: "/staff/issues", icon: "construction" },
  { label: "Computers", href: "/staff/centre/computers", icon: "computer" },
  { label: "Messages", href: "/staff/centre/messages", icon: "mail" },
  { label: "Support tickets", href: "/staff/support/tickets", icon: "support_agent" },
  { label: "Centre profile", href: "/staff/centre/profile", icon: "location_on" },
  { label: "Centre reports", href: "/staff/centre/reports", icon: "bar_chart" },
  { label: "Payments", href: "/staff/centre/payments", icon: "payments" },
  { label: "Approvals", href: "/staff/registration/requests", icon: "fact_check" },
  { label: "Registrations", href: "/staff/registration", icon: "how_to_reg", also: ["/staff/registration/students"] },
  { label: "Course progress", href: "/staff/teaching", icon: "play_circle" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Exam seats", href: "/staff/exam-seats", icon: "event_seat" },
  { label: "Exam day", href: "/staff/exam-day", icon: "monitor_heart" },
];

/** B2: the director reads payments and registrations; management reads payments. */
const DIRECTOR_NAV: NavItem[] = [
  { label: "Dashboard", href: "/staff/dashboard", icon: "dashboard", also: ["/staff/dashboard/students"] },
  { label: "Centres", href: "/staff/dashboard/centres", icon: "location_on" },
  { label: "Course readiness", href: "/staff/dashboard/courses", icon: "menu_book" },
  { label: "Programmes", href: "/staff/dashboard/programmes", icon: "school" },
  { label: "Reports", href: "/staff/dashboard/reports", icon: "bar_chart" },
  { label: "Payments", href: "/staff/payments", icon: "payments" },
  { label: "Registration", href: "/staff/registration", icon: "how_to_reg" },
  { label: "Course content", href: "/staff/teaching", icon: "play_circle" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Assessments", href: "/staff/assessments", icon: "quiz" },
  { label: "Exam day", href: "/staff/exam-day", icon: "monitor_heart" },
  { label: "Online exams", href: "/staff/proctoring", icon: "videocam" },
  { label: "Marking", href: "/staff/marking", icon: "grading" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
  { label: "Sessions & semesters", href: "/staff/academic-setup/sessions", icon: "calendar_today", also: ["/staff/academic-setup"] },
  { label: "Transcripts", href: "/staff/transcripts", icon: "description" },
  { label: "Centre issues", href: "/staff/issues", icon: "construction" },
  { label: "Profile requests", href: "/staff/students/profile-requests", icon: "badge" },
  { label: "Support tickets", href: "/staff/support/tickets", icon: "support_agent" },
  { label: "Help articles", href: "/staff/support/articles", icon: "article" },
  { label: "Course forums", href: "/staff/forum", icon: "forum" },
  { label: "Facilitator groups", href: "/staff/groups", icon: "groups" },
  { label: "Message templates", href: "/staff/templates", icon: "mail" },
];
const MANAGEMENT_NAV: NavItem[] = [
  { label: "Overview", href: "/staff/dashboard", icon: "dashboard", also: ["/staff/dashboard/students"] },
  { label: "Centres", href: "/staff/dashboard/centres", icon: "location_on" },
  { label: "Programmes", href: "/staff/dashboard/programmes", icon: "school" },
  { label: "Pass rates", href: "/staff/dashboard/results", icon: "task_alt" },
  { label: "Reports", href: "/staff/dashboard/reports", icon: "bar_chart" },
  { label: "Payments", href: "/staff/payments", icon: "payments" },
  { label: "Course content", href: "/staff/teaching", icon: "play_circle" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Online exams", href: "/staff/proctoring", icon: "videocam" },
  { label: "Assessments", href: "/staff/assessments", icon: "quiz" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
  { label: "Sessions & semesters", href: "/staff/academic-setup/sessions", icon: "calendar_today" },
  { label: "Transcripts", href: "/staff/transcripts", icon: "description" },
  { label: "Support tickets", href: "/staff/support/tickets", icon: "support_agent" },
  { label: "Course forums", href: "/staff/forum", icon: "forum" },
];

/** B6: the HOD, the dean (faculty board) and the Registry (Senate's decisions) work in Results. */
const RESULTS_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
];

/** B10: the Registry also checks and signs transcripts. */
const REGISTRY_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "Results", href: "/staff/results", icon: "task_alt" },
  { label: "Transcripts", href: "/staff/transcripts", icon: "description" },
];
/** B8: the HOD also reads her department's assessments, marking and gradebooks. */
const HOD_NAV: NavItem[] = [...RESULTS_NAV, { label: "Assessments", href: "/staff/assessments", icon: "quiz" }];

/** B4: facilitators see their courses' live classes (read only). */
const FACILITATOR_NAV: NavItem[] = [
  { label: "Home", href: "/staff", icon: "home" },
  { label: "My groups", href: "/staff/groups", icon: "groups" },
  { label: "Course forums", href: "/staff/forum", icon: "forum" },
  { label: "Live classes", href: "/staff/live-classes", icon: "videocam" },
  { label: "Coursework marking", href: "/staff/assessments/marking", icon: "edit_note" },
  { label: "Assessments", href: "/staff/assessments", icon: "quiz" },
];

/** The menu for a role, with counts beside items (profile requests waiting). */
export function withCounts(nav: NavItem[], counts: Record<string, number | undefined>): NavItem[] {
  return nav.map((i) => (counts[i.href] ? { ...i, count: counts[i.href] } : i));
}

export function staffNav(role: RoleCode | undefined): NavItem[] {
  if (role === "ODEL_ADMIN") return ADMIN_NAV;
  if (role === "CENTRE_COORDINATOR") return COORDINATOR_NAV;
  if (role === "ODEL_DIRECTOR") return DIRECTOR_NAV;
  if (role === "MANAGEMENT") return MANAGEMENT_NAV;
  if (role === "LECTURER") return LECTURER_NAV;
  if (role === "FACILITATOR") return FACILITATOR_NAV;
  if (role === "EXAM_OFFICER") return EXAM_OFFICER_NAV;
  if (role === "INVIGILATOR") return INVIGILATOR_NAV;
  if (role === "REGISTRY") return REGISTRY_NAV;
  if (role === "HOD") return HOD_NAV;
  if (role === "DEAN") return RESULTS_NAV;
  return HOME_NAV;
}

export const STAFF_FOOTER: NavItem[] = [
  { label: "Help", href: "/staff/help", icon: "help" },
  { label: "Settings", href: "/staff/settings", icon: "settings" },
];

/** Provider console menu (D10). Universities and the audit trail are built in B0. */
export const CONSOLE_NAV: NavItem[] = [
  { label: "Universities", href: "/", icon: "account_balance", also: ["/universities"] },
  { label: "Settlement", href: "/settlement", icon: "payments" },
  { label: "Platform health", href: "/health", icon: "monitor_heart" },
  { label: "Feature switches", href: "/features", icon: "toggle_on" },
  { label: "Support view", href: "/support", icon: "support_agent" },
  { label: "Platform tickets", href: "/support/tickets", icon: "support_agent" },
  { label: "Help articles", href: "/support/articles", icon: "article" },
  { label: "Audit trail", href: "/audit", icon: "history" },
  { label: "Releases", href: "/releases", icon: "rocket_launch" },
];

export const CONSOLE_FOOTER: NavItem[] = [
  { label: "Help", href: "/help", icon: "help" },
  { label: "Settings", href: "/settings", icon: "settings" },
];

/** Label for a section that is not built yet, from its first path segment. */
export function sectionLabel(path: string, surface: "console" | "university"): string {
  const items = surface === "console" ? [...CONSOLE_NAV, ...CONSOLE_FOOTER] : [...ADMIN_NAV, ...STAFF_FOOTER];
  const segs = path.split("?")[0].split("/").filter(Boolean);
  const first = surface === "console" ? `/${segs[0] ?? ""}` : `/staff/${segs[1] ?? ""}`;
  return items.find((i) => i.href === first)?.label ?? "This page";
}

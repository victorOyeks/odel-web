import type { PublicTenant, StaffSignIn } from "@/lib/types";

/** The three ways a university's staff can prove who they are (the authenticator two-step follows each). */
export const STAFF_SIGN_IN_METHODS: { key: StaffSignIn; title: string; body: string }[] = [
  {
    key: "GOOGLE",
    title: "Google Workspace",
    body: "Staff choose “Continue with Google” and use their Google work account.",
  },
  {
    key: "MICROSOFT",
    title: "Microsoft 365",
    body: "Staff choose “Continue with Microsoft” and use their Microsoft work or school account.",
  },
  {
    key: "EMAIL_CODE",
    title: "Email code",
    body: "Any email provider, for example Zoho or the university’s own mail server. Staff type their work email and we send them a 6-digit code.",
  },
];

export function staffSignInLabel(m: StaffSignIn | undefined): string {
  return STAFF_SIGN_IN_METHODS.find((x) => x.key === m)?.title ?? "Google Workspace";
}

/**
 * The university's method (API builds before 28 Nov 2026 sent none: Google). The console signs in with email and password
 * on its own page and never asks this.
 */
export function staffSignInOf(t: Pick<PublicTenant, "staffSignIn">, surface?: "university" | "console"): StaffSignIn {
  const m = t.staffSignIn;
  if (surface === "console" || !m || m === "PASSWORD") return "GOOGLE";
  return m;
}

/** The staff email domain, under its new or old name. */
export function staffDomainOf(t: Pick<PublicTenant, "staffEmailDomain" | "googleDomain">): string {
  return t.staffEmailDomain ?? t.googleDomain ?? "";
}

/** "Sign in with your Microsoft work account" (the same sentence the invitation emails use). */
export function staffSignInHow(m: StaffSignIn): string {
  switch (m) {
    case "MICROSOFT":
      return "Sign in with your Microsoft work account";
    case "EMAIL_CODE":
      return "Sign in with a code sent to your work email";
    default:
      return "Sign in with your Google work account";
  }
}

/** What did the first step: "Google", "Microsoft" or "the emailed code". */
export function firstStepName(m: StaffSignIn): string {
  return m === "MICROSOFT" ? "Microsoft" : m === "EMAIL_CODE" ? "the emailed code" : "Google";
}

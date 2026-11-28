import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContext, getSession } from "@/lib/api/server";
import { safeNext } from "@/lib/host";
import { AuthEyebrow, AuthLayout, AuthLead, AuthTitle } from "@/components/auth/auth-layout";
import { pathForStage } from "@/components/auth/routing";
import { Banner } from "@/components/ui/banner";
import { ConsoleSignInForm } from "@/components/console/console-sign-in";

export const metadata: Metadata = { title: "Sign in to the console" };

type Notice = { tone: "info" | "success" | "warning" | "danger"; title: string; body: string };

function noticeFor(error: string | undefined, reason: string | undefined, signedOut: boolean): Notice | null {
  switch (error) {
    case "wrong_method":
      return {
        tone: "info",
        title: "The console now signs in with your email and password",
        body: "Google sign-in is no longer used here. First time with a password? Choose First time here? Set your password below.",
      };
    case "expired":
      return { tone: "warning", title: "Sign-in took too long", body: "For your security it timed out. Sign in again." };
    case "too_many_attempts":
      return {
        tone: "danger",
        title: "Too many wrong codes",
        body: "For your security we ended this sign-in. Sign in again and use the newest code from your authenticator app.",
      };
    case "paused":
      return {
        tone: "warning",
        title: "Sign-in is paused for 15 minutes",
        body: "There were five wrong passwords. Wait 15 minutes, or choose Forgot password? to set a new one now.",
      };
  }
  if (reason === "idle") {
    return { tone: "info", title: "You were signed out", body: "For security we sign you out after 30 minutes without activity. Sign in again to continue." };
  }
  if (signedOut) return { tone: "success", title: "You signed out", body: "Sign in again any time." };
  return null;
}

/** The provider console's sign-in: email and password, then the authenticator two-step (W-03). Platform team only. */
export default async function ConsoleSignInPage({ searchParams }: PageProps<"/console/sign-in">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const ctx = await getContext();
  if (!ctx.ok) return null;
  const next = safeNext(str("next"), "/");

  // Already signed in (or half-way through): carry on instead of starting again.
  if (!str("error") && !str("reason") && !str("signedOut")) {
    const session = await getSession();
    if (session) redirect(pathForStage(session.stage, "console", next));
  }
  const notice = noticeFor(str("error"), str("reason"), str("signedOut") === "1");

  return (
    <AuthLayout ctx={ctx.data} surface="console">
      <div className="flex flex-col gap-2">
        <AuthEyebrow>Provider console</AuthEyebrow>
        <AuthTitle>Sign in to the console</AuthTitle>
      </div>
      <AuthLead>Use your work email and your console password.</AuthLead>
      {notice ? (
        <Banner tone={notice.tone} title={notice.title}>
          {notice.body}
        </Banner>
      ) : null}
      <ConsoleSignInForm next={next} initialEmail={str("email") ?? ""} />
    </AuthLayout>
  );
}

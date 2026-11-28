import type { Metadata } from "next";
import { getContext } from "@/lib/api/server";
import { safeNext } from "@/lib/host";
import { AuthLayout } from "@/components/auth/auth-layout";
import { ConsolePasswordFlow } from "@/components/console/console-sign-in";

export const metadata: Metadata = { title: "Set your password" };

/**
 * "Set your password" (first time, or from the invitation email: ?invited=1 / ?first=1) and "Forgot password?": a code to
 * the work email, a new password, then the two-step. The answers never say whether an address is on the platform team.
 */
export default async function ConsolePasswordPage({ searchParams }: PageProps<"/console/sign-in/password">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const ctx = await getContext();
  if (!ctx.ok) return null;
  const first = str("first") === "1" || str("invited") === "1";
  return (
    <AuthLayout ctx={ctx.data} surface="console">
      <ConsolePasswordFlow initialEmail={str("email") ?? ""} kind={first ? "first" : "forgot"} next={safeNext(str("next"), "/")} />
    </AuthLayout>
  );
}

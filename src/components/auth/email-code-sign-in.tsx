"use client";

import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api/client";
import { hardNavigate } from "@/lib/navigate";
import { cn } from "@/lib/cn";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { OtpInput } from "./otp-input";

/** POST /auth/email-code/start and /resend: the same body whether or not the address is a staff account. */
interface CodeSent {
  flowId: string;
  email: string;
  codeSent: boolean;
  expiresInSeconds: number;
  resendInSeconds: number;
  sendsLeftThisHour: number;
}

const linkCls = "inline-flex min-h-12 items-center font-semibold text-brand underline-offset-4 hover:underline md:min-h-0";

function useSecondsLeft(until: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

type Problem = { tone: "warning" | "danger" | "info"; title: string; body: string };

/** Refusals after a right code (the mailbox is proven, so the reason is shown). */
function problemFor(code: string, message: string | undefined): Problem | null {
  switch (code) {
    case "suspended":
      return { tone: "danger", title: "Your staff account is suspended", body: "Contact the ODeL office if you think this is a mistake." };
    case "no_role":
      return { tone: "warning", title: "You do not have a role in the portal yet", body: "Ask the ODeL office to give you a role, then sign in again." };
    case "not_linked":
      return { tone: "warning", title: "This email is not on the staff list", body: "Ask the ODeL office to add you to the portal, then sign in again." };
    case "wrong_method":
    case "university_suspended":
      return { tone: "warning", title: "Sign-in changed", body: message ?? "Reload this page to continue." };
  }
  return null;
}

/**
 * Staff sign-in by a code sent to the work email (universities on any email provider): the email, then the 6-digit
 * code, then the authenticator two-step as usual. The answer never says whether an address has an account.
 */
export function EmailCodeSignIn({ domain, universityName, next }: { domain: string; universityName: string; next: string }) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState<"start" | "verify" | "resend" | null>(null);
  const [until, setUntil] = useState(0);
  const left = useSecondsLeft(until);
  const labelId = useId();

  function restart(message: string | null) {
    setSent(null);
    setCode("");
    setCodeError(null);
    setInfo(message);
  }

  async function start() {
    const typed = email.trim();
    setProblem(null);
    setInfo(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return setEmailError(`Enter your work email, for example name@${domain || "university.edu.ng"}.`);
    if (domain && !typed.toLowerCase().endsWith(`@${domain.toLowerCase()}`)) {
      return setEmailError(`Use your @${domain} work email. If you are new, ask the ODeL office to add you to the portal.`);
    }
    setEmailError(null);
    setBusy("start");
    const r = await api<CodeSent>("POST", "/auth/email-code/start", { email: typed, returnTo: next });
    setBusy(null);
    if (r.ok) {
      setSent(r.data);
      setCode("");
      setUntil(Date.now() + r.data.resendInSeconds * 1000);
      if (!r.data.codeSent) setInfo("We sent you a code a moment ago. Use that one.");
      return;
    }
    const e = r.error;
    const p = problemFor(e.error, e.message);
    if (p) return setProblem(p);
    setEmailError(e.fields?.email ?? e.message ?? "We could not send a code. Try again.");
  }

  async function verify() {
    if (!sent) return;
    if (code.length !== 6) return setCodeError("Enter all 6 digits from the email.");
    setBusy("verify");
    setCodeError(null);
    setInfo(null);
    const r = await api<{ next: string }>("POST", "/auth/email-code/verify", { flowId: sent.flowId, code });
    if (r.ok) {
      hardNavigate(r.data.next);
      return;
    }
    setBusy(null);
    setCode("");
    const e = r.error;
    if (e.error === "new_code_sent") {
      setInfo(e.message ?? "That code was wrong three times, so we sent a new one. Use the newest email.");
      setUntil(Date.now() + (e.resendInSeconds ?? 60) * 1000);
      return;
    }
    if (e.error === "expired") return restart(e.message ?? "This took too long. Enter your work email again.");
    const p = problemFor(e.error, e.message);
    if (p) {
      setSent(null);
      return setProblem(p);
    }
    if (e.error === "code_expired") setUntil(0); // offer "Send a new code" at once
    setCodeError(e.message ?? "That code did not work. Try again.");
  }

  async function resend() {
    if (!sent) return;
    setBusy("resend");
    setCodeError(null);
    const r = await api<CodeSent>("POST", "/auth/email-code/resend", { flowId: sent.flowId });
    setBusy(null);
    if (r.ok) {
      setSent(r.data);
      setInfo(`We sent a new code to ${r.data.email}.`);
      setUntil(Date.now() + r.data.resendInSeconds * 1000);
      setCode("");
      return;
    }
    if (r.error.error === "expired") return restart(r.error.message ?? "This took too long. Enter your work email again.");
    if (r.error.error === "resend_too_soon") setUntil(Date.now() + (r.error.retryInSeconds ?? 60) * 1000);
    setCodeError(r.error.message ?? "We could not send a new code. Try again.");
  }

  if (!sent) {
    return (
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        {problem ? (
          <Banner tone={problem.tone} title={problem.title}>
            {problem.body}
          </Banner>
        ) : null}
        {info ? <Banner tone="info" title={info} /> : null}
        <TextField
          id="staff-email"
          type="email"
          label="Work email"
          placeholder={`name@${domain || "university.edu.ng"}`}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setEmailError(null);
          }}
          error={emailError ?? undefined}
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
        />
        <Button type="submit" size="lg" block loading={busy === "start"} trailingIcon="arrow_forward">
          Email me a code
        </Button>
      </form>
    );
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
    >
      <div className="flex flex-col gap-1">
        <p className="text-h4 text-ink">Check your email</p>
        <p className="text-body text-ink-2">
          If <span className="font-semibold break-all text-ink">{sent.email}</span> is a staff account at {universityName}, we have sent it a 6-digit code. It
          works for {Math.max(1, Math.round(sent.expiresInSeconds / 60))} minutes. Check your spam folder too.
        </p>
      </div>
      {info ? <Banner tone="info" title={info} /> : null}
      <div className="flex flex-col gap-2">
        <p id={labelId} className="text-label text-ink">
          Code from the email
        </p>
        <OtpInput value={code} onChange={setCode} labelledBy={labelId} describedBy={codeError ? `${labelId}-err` : undefined} invalid={!!codeError} autoFocus />
        {codeError ? (
          <p id={`${labelId}-err`} role="alert" className="text-body-sm text-danger">
            {codeError}
          </p>
        ) : null}
        {left > 0 ? (
          <p className="text-body-sm text-ink-2" aria-live="off">
            You can ask for a new code in <span className="font-mono">{mmss(left)}</span>
          </p>
        ) : (
          <button type="button" className={cn(linkCls, "w-fit")} onClick={resend} disabled={busy === "resend"}>
            {busy === "resend" ? "Sending…" : "Send a new code"}
          </button>
        )}
      </div>
      <Button type="submit" size="lg" block loading={busy === "verify"}>
        Continue
      </Button>
      <button type="button" className={cn(linkCls, "w-fit")} onClick={() => restart(null)}>
        Use a different email
      </button>
      <p className="text-body-sm text-ink-3">No email after a few minutes? Check the address, or ask the ODeL office to check you are on the staff list.</p>
    </form>
  );
}

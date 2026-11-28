"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { api } from "@/lib/api/client";
import { hardNavigate } from "@/lib/navigate";
import type { ApiError } from "@/lib/types";
import { cn } from "@/lib/cn";
import { AuthEyebrow, AuthLead, AuthTitle } from "@/components/auth/auth-layout";
import { OtpInput } from "@/components/auth/otp-input";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { TextField } from "@/components/ui/text-field";
import { PasswordField, RulesList, rulesMet, usePasswordRules } from "@/components/student/auth";

// The provider console's own sign-in (owner's decision, 28 Nov 2026): email and password, then the authenticator two-step.
// "Set your password / Forgot password" emails a 6-digit code first. No word "university" on these screens.

const RULES = "/auth/console/password-rules";
const linkCls = "inline-flex min-h-12 items-center font-semibold text-brand underline-offset-4 hover:underline md:min-h-0";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const atTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso)).toLowerCase();

function passwordHref(email: string, kind: "forgot" | "first") {
  const q = new URLSearchParams();
  if (email.trim()) q.set("email", email.trim());
  if (kind === "first") q.set("first", "1");
  const s = q.toString();
  return `/sign-in/password${s ? `?${s}` : ""}`;
}

function TwoStepNote() {
  return (
    <p className="flex items-start gap-2 text-body-sm text-ink-3">
      <Icon name="lock" size={16} className="mt-0.5 shrink-0" />
      After your password you confirm it is you with the 6-digit code from your authenticator app.
    </p>
  );
}

// ---------------------------------------------------------------- sign in

/** "Sign in to the console": email, password, then /auth/continue (the two-step). */
export function ConsoleSignInForm({ next, initialEmail = "" }: { next: string; initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const paused = err?.error === "locked";

  async function submit() {
    if (!EMAIL_RE.test(email.trim())) return setErr({ error: "invalid", fields: { email: "Enter your work email, for example name@oyeksglobal.com." } });
    if (!password) return setErr({ error: "invalid", fields: { password: "Enter your password." } });
    setBusy(true);
    setErr(null);
    const r = await api<{ next: string }>("POST", "/auth/console/sign-in", { email: email.trim(), password, returnTo: next });
    if (r.ok) return hardNavigate(r.data.next);
    setBusy(false);
    setPassword("");
    setErr(r.error);
  }

  const emailErr = err?.fields?.email;
  const pwErr = err?.fields?.password ?? (err?.error === "wrong_password" ? err.message : undefined);
  const refused = err && ["suspended", "no_role", "not_linked"].includes(err.error);
  const other = err && !emailErr && !pwErr && !paused && !refused;

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {paused ? (
        <Banner
          tone="warning"
          icon="schedule"
          title="Sign-in is paused for 15 minutes"
          action={
            <Link href={passwordHref(email, "forgot")} className="min-h-12 underline md:min-h-0">
              Set a new password
            </Link>
          }
        >
          There were five wrong passwords{err?.retryAt ? `. Try again after ${atTime(err.retryAt)}` : ""}, or set a new password now with a code sent to your email.
        </Banner>
      ) : null}
      {refused ? (
        <Banner tone={err!.error === "suspended" ? "danger" : "warning"} title={err!.error === "suspended" ? "Your platform account is suspended" : "You cannot sign in yet"}>
          {err!.message}
        </Banner>
      ) : null}
      {other ? <Banner tone="danger" title="Could not sign in">{err!.message ?? "Something went wrong. Try again."}</Banner> : null}
      <TextField
        id="console-email"
        type="email"
        label="Email"
        placeholder="name@oyeksglobal.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (emailErr) setErr(null);
        }}
        error={emailErr}
        autoComplete="username"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus={!initialEmail}
      />
      <div className="flex flex-col gap-1">
        <PasswordField label="Password" value={password} onChange={setPassword} error={pwErr} autoComplete="current-password" disabled={paused} autoFocus={!!initialEmail} />
        <Link href={passwordHref(email, "forgot")} className={cn(linkCls, "self-end")}>
          Forgot password?
        </Link>
      </div>
      <Button type="submit" size="lg" block loading={busy} disabled={paused}>
        Sign in
      </Button>
      <TwoStepNote />
      <Link href={passwordHref(email, "first")} className={cn(linkCls, "w-fit")}>
        First time here? Set your password
      </Link>
    </form>
  );
}

// ---------------------------------------------------------------- set your password / forgot password

/** POST /auth/console/password/start and /resend: the same body whether or not the address is a platform account. */
interface CodeSent {
  flowId: string;
  email: string;
  codeSent: boolean;
  expiresInSeconds: number;
  resendInSeconds: number;
  sendsLeftThisHour: number;
}

function useSecondsLeft(until: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Steps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-label-sm text-ink-2">Step {step} of 3 · then your authenticator code</p>
      <div className="flex gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-brand" : "bg-muted")} />
        ))}
      </div>
    </div>
  );
}

/**
 * Email → 6-digit code → new password → the two-step (set up the authenticator the first time; an existing one is kept).
 * kind "first" (invitation, or an account from before passwords) and "forgot" differ only in wording.
 */
export function ConsolePasswordFlow({ initialEmail, kind, next }: { initialEmail: string; kind: "first" | "forgot"; next: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState<"start" | "verify" | "resend" | "save" | null>(null);
  const [until, setUntil] = useState(0);
  const left = useSecondsLeft(until);
  const labelId = useId();
  const rulesId = useId();
  const rules = usePasswordRules(RULES);
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const [pwErr, setPwErr] = useState<ApiError | null>(null);
  const first = kind === "first";

  function restart(message: string | null) {
    setSent(null);
    setToken(null);
    setCode("");
    setCodeError(null);
    setInfo(message);
  }

  async function start() {
    const typed = email.trim();
    setProblem(null);
    setInfo(null);
    if (!EMAIL_RE.test(typed)) return setEmailError("Enter your work email, for example name@oyeksglobal.com.");
    setEmailError(null);
    setBusy("start");
    const r = await api<CodeSent>("POST", "/auth/console/password/start", { email: typed });
    setBusy(null);
    if (r.ok) {
      setSent(r.data);
      setCode("");
      setUntil(Date.now() + r.data.resendInSeconds * 1000);
      if (!r.data.codeSent) setInfo("We sent you a code a moment ago. Use that one.");
      return;
    }
    if (r.error.error === "too_many_codes") return setProblem(r.error);
    setEmailError(r.error.fields?.email ?? r.error.message ?? "We could not send a code. Try again.");
  }

  async function verify() {
    if (!sent) return;
    if (code.length !== 6) return setCodeError("Enter all 6 digits from the email.");
    setBusy("verify");
    setCodeError(null);
    setInfo(null);
    const r = await api<{ token: string }>("POST", "/auth/console/password/verify", { flowId: sent.flowId, code });
    setBusy(null);
    setCode("");
    if (r.ok) return setToken(r.data.token);
    const e = r.error;
    if (e.error === "new_code_sent") {
      setInfo(e.message ?? "That code was wrong three times, so we sent a new one. Use the newest email.");
      setUntil(Date.now() + (e.resendInSeconds ?? 60) * 1000);
      return;
    }
    if (e.error === "expired") return restart(e.message ?? "This took too long. Enter your work email again.");
    if (["suspended", "no_role", "not_linked"].includes(e.error)) {
      setSent(null);
      return setProblem(e);
    }
    if (e.error === "code_expired") setUntil(0); // offer "Send a new code" at once
    setCodeError(e.message ?? "That code did not work. Try again.");
  }

  async function resend() {
    if (!sent) return;
    setBusy("resend");
    setCodeError(null);
    const r = await api<CodeSent>("POST", "/auth/console/password/resend", { flowId: sent.flowId });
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

  async function save() {
    if (!token) return;
    if (!rulesMet(rules, p)) return setPwErr({ error: "weak", fields: { password: rules?.hint ?? "At least 8 characters, with a letter and a number." } });
    if (p !== c) return setPwErr({ error: "match", fields: { confirmPassword: "The two passwords do not match." } });
    setBusy("save");
    setPwErr(null);
    const r = await api<{ next: string }>("POST", "/auth/console/password/complete", { token, password: p, confirmPassword: c, returnTo: next });
    if (r.ok) return hardNavigate(r.data.next);
    setBusy(null);
    if (r.error.error === "expired") return restart(r.error.message ?? "This took too long. Enter your work email again.");
    setPwErr(r.error);
  }

  const title = first ? "Set your password" : "Forgot your password?";

  // Step 3: the new password.
  if (token) {
    return (
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <Steps step={3} />
        <AuthTitle>{first ? "Choose your password" : "Choose a new password"}</AuthTitle>
        <AuthLead>For {sent?.email ?? email.trim()}. Next you confirm it is you with your authenticator app.</AuthLead>
        {pwErr && !pwErr.fields ? (
          <Banner tone="danger" title="Not saved">
            {pwErr.message}
          </Banner>
        ) : null}
        <div className="flex flex-col gap-2">
          <PasswordField
            label="New password"
            value={p}
            onChange={setP}
            error={pwErr?.fields?.password}
            autoComplete="new-password"
            autoFocus
            hint={rules ? undefined : "At least 8 characters, with a letter and a number."}
          />
          <RulesList rules={rules} password={p} id={rulesId} />
        </div>
        <PasswordField label="Confirm password" value={c} onChange={setC} error={pwErr?.fields?.confirmPassword} autoComplete="new-password" />
        <Button type="submit" size="lg" block loading={busy === "save"} trailingIcon="arrow_forward">
          Save and continue
        </Button>
        <p className="text-body-sm text-ink-3">Saving signs you out of the console on every other browser.</p>
      </form>
    );
  }

  // Step 2: the emailed code.
  if (sent) {
    return (
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <Steps step={2} />
        <AuthTitle>Check your email</AuthTitle>
        <AuthLead>
          If <span className="font-semibold break-all text-ink">{sent.email}</span> is on the platform team, we have sent it a 6-digit code. It works for{" "}
          {Math.max(1, Math.round(sent.expiresInSeconds / 60))} minutes. Check your spam folder too.
        </AuthLead>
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
        <p className="text-body-sm text-ink-3">No email after a few minutes? Check the address, or ask a platform admin to check you are on the platform team.</p>
      </form>
    );
  }

  // Step 1: the work email.
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <div className="flex flex-col gap-2">
        <AuthEyebrow>Provider console</AuthEyebrow>
        <AuthTitle>{title}</AuthTitle>
      </div>
      <AuthLead>
        {first
          ? "Enter your work email. We will email you a 6-digit code, then you choose your password."
          : "Enter your work email. We will email you a 6-digit code, then you choose a new password."}
      </AuthLead>
      {problem ? (
        <Banner tone={problem.error === "suspended" ? "danger" : "warning"} title={problem.error === "too_many_codes" ? "Too many codes" : "You cannot sign in yet"}>
          {problem.message}
        </Banner>
      ) : null}
      {info ? <Banner tone="info" title={info} /> : null}
      <TextField
        id="console-password-email"
        type="email"
        label="Email"
        placeholder="name@oyeksglobal.com"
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
      <TwoStepNote />
      <Link href="/sign-in" className={cn(linkCls, "w-fit")}>
        Back to sign in
      </Link>
    </form>
  );
}

// ---------------------------------------------------------------- settings: change password

/** Settings › Your password (signed in). Every other browser signed in to the console is signed out. */
export function ChangePasswordCard() {
  const rules = usePasswordRules(RULES);
  const [current, setCurrent] = useState("");
  const [p, setP] = useState("");
  const [c, setC] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ApiError | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const rulesId = useId();

  async function submit() {
    setDone(null);
    if (!current) return setErr({ error: "invalid", fields: { currentPassword: "Enter your current password." } });
    if (!rulesMet(rules, p)) return setErr({ error: "weak", fields: { newPassword: rules?.hint ?? "At least 8 characters, with a letter and a number." } });
    if (p !== c) return setErr({ error: "match", fields: { confirmPassword: "The two passwords do not match." } });
    setBusy(true);
    setErr(null);
    const r = await api<{ otherSessionsEnded: number }>("POST", "/me/console-password", { currentPassword: current, newPassword: p, confirmPassword: c });
    setBusy(false);
    if (r.ok) {
      setDone(r.data.otherSessionsEnded);
      setCurrent("");
      setP("");
      setC("");
      return;
    }
    if (r.error.error === "locked") return hardNavigate("/sign-in?error=paused");
    setErr(r.error);
  }

  return (
    <form
      noValidate
      className="flex max-w-[480px] flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {done !== null ? (
        <Banner tone="success" title="Password changed">
          {done === 0 ? "You were not signed in anywhere else." : `We signed you out of ${done} other ${done === 1 ? "browser" : "browsers"}.`} Use the new password
          next time.
        </Banner>
      ) : null}
      {err && !err.fields ? <Banner tone="danger" title="Not changed">{err.message}</Banner> : null}
      <PasswordField label="Current password" value={current} onChange={setCurrent} error={err?.fields?.currentPassword} autoComplete="current-password" />
      <div className="flex flex-col gap-2">
        <PasswordField label="New password" value={p} onChange={setP} error={err?.fields?.newPassword} autoComplete="new-password" />
        <RulesList rules={rules} password={p} id={rulesId} />
      </div>
      <PasswordField label="Confirm new password" value={c} onChange={setC} error={err?.fields?.confirmPassword} autoComplete="new-password" />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy}>
          Change password
        </Button>
        <p className="text-body-sm text-ink-3">Changing it signs you out on every other browser.</p>
      </div>
    </form>
  );
}

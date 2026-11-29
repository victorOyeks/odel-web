"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { REQUEST_TONE_B3, bytesLabel } from "@/lib/b3";
import { formatDate, formatWhen } from "@/lib/format";
import { NG_STATES } from "@/lib/staff-roles";
import type { CorrectionFieldOption, EmailChangeSent, FullProfile, MyRequestList, ProfileRequest, ProfileUploadTicket, Security, SignedInDevice } from "@/lib/types-b3";
import { useAction } from "@/lib/use-action";
import { OtpInput } from "@/components/auth/otp-input";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { SelectField, TextArea } from "@/components/ui/fields";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon-names";
import { Panel } from "@/components/ui/panel";
import { TextField } from "@/components/ui/text-field";

type Open = null | "phone" | "email" | "password" | "codes" | "devices" | "address" | "kin" | "photo" | "correction";

/** Browser → the signed link the API gave. */
async function sendFile(purpose: "PHOTO" | "PROOF", file: Blob, fileName: string, contentType: string): Promise<{ ok: true; key: string } | { ok: false; message: string }> {
  const t = await api<ProfileUploadTicket>("POST", "/student-profile/uploads", { purpose, fileName, contentType, size: file.size });
  if (!t.ok) return { ok: false, message: t.error.fields?.size ?? t.error.fields?.fileName ?? t.error.message ?? "We could not start the upload. Try again." };
  try {
    const r = await fetch(t.data.uploadUrl, { method: t.data.method ?? "PUT", headers: t.data.headers ?? { "Content-Type": contentType }, body: file });
    if (!r.ok) throw new Error(String(r.status));
  } catch {
    return { ok: false, message: "The upload did not finish. Check your connection and try again." };
  }
  return { ok: true, key: t.data.key };
}

/** Crops the middle square and shrinks it to 600 × 600 JPEG (well under 2 MB) before it leaves the phone. */
async function squarePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("bad image"));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const out = Math.min(600, side);
    const c = document.createElement("canvas");
    c.width = out;
    c.height = out;
    c.getContext("2d")!.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("no blob"))), "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** L-14 My profile with L-14b … L-14j. */
export function ProfileView({ p, security, requests, requestsTotal = requests.length }: { p: FullProfile; security: Security | null; requests: ProfileRequest[]; requestsTotal?: number }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<string | null>(null);
  const close = () => setOpen(null);
  const saved = (msg: string) => {
    setOpen(null);
    setToast(msg);
    router.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const pendingPhoto = p.pendingPhoto;
  const pending = (field: string) => (p.openRequests ?? []).find((r) => r.field === field);
  const nameReq = (p.openRequests ?? []).filter((r) => r.kind === "CORRECTION");
  const rc = security?.recoveryCodes;

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {toast ? <Banner tone="success" title={toast} /> : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          {p.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.photo.url} alt="" className="size-16 shrink-0 rounded-full object-cover sm:size-20" />
          ) : (
            <span aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-muted text-h3 text-brand sm:size-20">
              {p.initials}
            </span>
          )}
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-h2 text-ink">{p.fullName}</h1>
            <p className="text-body text-ink-2">
              {p.matricNumber} · {p.programme.name} · {p.levelLabel}
            </p>
          </div>
        </div>
        <Button variant="secondary" leadingIcon="photo_camera" onClick={() => setOpen("photo")}>
          {pendingPhoto ? "Change the waiting photo" : "Change photo"}
        </Button>
      </div>
      {pendingPhoto ? (
        <Banner tone="info" icon="hourglass_top" title="New photo waiting for the ODeL office">
          Sent {formatWhen(pendingPhoto.submittedAt)}. Your current photo stays on your exam slip until they approve it. We email you the decision.
        </Banner>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className="flex flex-col gap-4 lg:gap-6">
          <Card title="Study record">
            <Row icon="school" title="Programme" sub={`${p.programme.name} · ${p.levelLabel}`} right={<Badge tone="neutral">{p.readOnly?.programme ?? "Set by the university"}</Badge>} />
            <Row icon="location_on" title="Study centre" sub={`${p.centre.name} · ${(p.readOnly?.centre ?? "only the ODeL office can change this").replace(/^Only/, "only")}`} right={<Badge tone="neutral">Set by the university</Badge>} />
            <Row
              icon="badge"
              title="Name, date of birth and gender"
              sub={
                nameReq.length
                  ? `Correction requested · waiting for the ODeL office (${nameReq.map((r) => r.fieldLabel).join(", ")})`
                  : `${p.fullName}${p.dateOfBirth ? ` · born ${formatDate(p.dateOfBirth)}` : ""}${p.gender ? ` · ${p.gender === "F" ? "Female" : p.gender === "M" ? "Male" : p.gender}` : ""}. Wrong? Ask the ODeL office to correct it.`
              }
              action="Request a correction"
              onAction={() => setOpen("correction")}
            />
          </Card>
          <Card title="Personal details">
            <Row icon="home_pin" title="Home address" sub={p.address ? `${p.address.line}, ${p.address.town}, ${p.address.state}` : "Not added yet"} action={p.address ? "Change" : "Add"} onAction={() => setOpen("address")} />
            <Row icon="family_restroom" title="Next of kin" sub={p.nextOfKin ? `${p.nextOfKin.name} (${p.nextOfKin.relationship}) · ${p.nextOfKin.phone}` : "Not added yet"} action={p.nextOfKin ? "Change" : "Add"} onAction={() => setOpen("kin")} />
          </Card>
        </div>
        <Card title="Contact and security">
          <Row icon="call" title="Phone" sub={p.phone ? `${p.maskedPhone ?? p.phone} · for your centre to call you` : "Not added · for your centre to call you"} action={p.phone ? "Change" : "Add"} onAction={() => setOpen("phone")} />
          <Row icon="mail" title="Email" sub={`${p.maskedEmail ?? p.email ?? "No email"} · sign-in, receipts and announcements`} action="Change" onAction={() => setOpen("email")} />
          <Row icon="lock" title="Password" sub={security?.passwordChangedAt ? `Changed ${formatDate(security.passwordChangedAt.slice(0, 10))}` : "Keep it to yourself"} action="Change" onAction={() => setOpen("password")} />
          <Row icon="key" title="Recovery codes" sub={rc ? `${rc.left} of ${rc.total} left · for when you cannot open your email` : "None yet · make some in case you cannot open your email"} action={rc ? "View" : "Make codes"} onAction={() => setOpen("codes")} />
          <Row icon="devices" title="Signed in on" sub={security?.sessions?.summary ?? "This browser"} action="Manage" onAction={() => setOpen("devices")} />
        </Card>
      </div>

      {requests.length ? <MyRequests requests={requests} total={requestsTotal} onChanged={(m) => saved(m)} /> : null}

      {open === "phone" ? <PhoneDialog open onClose={close} p={p} onSaved={saved} /> : null}
      {open === "email" ? <EmailDialog open onClose={close} p={p} onSaved={saved} /> : null}
      {open === "password" ? <PasswordDialog open onClose={close} onSaved={saved} /> : null}
      {open === "codes" ? <CodesDialog open onClose={close} security={security} onMade={() => router.refresh()} /> : null}
      {open === "devices" ? <DevicesDialog open onClose={close} onChanged={() => router.refresh()} /> : null}
      {open === "address" ? <AddressDialog open onClose={close} p={p} onSaved={saved} /> : null}
      {open === "kin" ? <KinDialog open onClose={close} p={p} onSaved={saved} /> : null}
      {open === "photo" ? <PhotoDialog open onClose={close} onSaved={saved} /> : null}
      {open === "correction" ? <CorrectionDialog open onClose={close} onSaved={saved} pending={pending} /> : null}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-lg border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-4 text-h4 text-ink sm:px-5">{title}</h2>
      <ul>{children}</ul>
    </section>
  );
}

function Row({ icon, title, sub, right, action, onAction }: { icon: IconName; title: string; sub: string; right?: ReactNode; action?: string; onAction?: () => void }) {
  return (
    <li className="flex items-start gap-3 border-b border-line px-4 py-3.5 last:border-0 sm:px-5">
      <Icon name={icon} className="mt-0.5 text-icon" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-label-lg text-ink">{title}</p>
        <p className="text-body-sm text-ink-2">{sub}</p>
      </div>
      {right}
      {action ? (
        <button type="button" onClick={onAction} className="inline-flex min-h-12 shrink-0 items-center px-2 text-label text-brand hover:underline md:min-h-0 md:py-1">
          {action}
          <span className="sr-only"> {title.toLowerCase()}</span>
        </button>
      ) : null}
    </li>
  );
}

const Footer = ({ onClose, busy, label, danger }: { onClose: () => void; busy: boolean; label: string; danger?: boolean }) => (
  <>
    <Button type="button" variant="ghost" onClick={onClose}>
      Cancel
    </Button>
    <Button type="submit" loading={busy} variant={danger ? "danger" : "primary"}>
      {label}
    </Button>
  </>
);

function FormError({ act }: { act: ReturnType<typeof useAction> }) {
  if (!act.error || Object.keys(act.fields).length) return null;
  return <Banner tone="danger" title={act.error.message ?? "That did not work. Try again."} />;
}

// ---------------------------------------------------------------- L-14b phone

function PhoneDialog({ open, onClose, p, onSaved }: { open: boolean; onClose: () => void; p: FullProfile; onSaved: (m: string) => void }) {
  const act = useAction();
  const [phone, setPhone] = useState(p.phone ?? "");
  const [pw, setPw] = useState("");
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Change phone number"
      description="For your study centre to call you. Codes always come by email."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run("save", "PATCH", "/student-profile", { phone: phone.trim(), password: pw });
        if (r.ok) onSaved("Phone number saved");
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "save"} label="Save number" />}
    >
      <FormError act={act} />
      <TextField label="New phone number" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0816 555 2290" error={act.fields.phone} autoFocus />
      <TextField label="Your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="To confirm it is you." error={act.fields.password ?? (act.error?.error === "wrong_password" ? act.error.message : undefined)} />
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14d / L-14e email

function EmailDialog({ open, onClose, p, onSaved }: { open: boolean; onClose: () => void; p: FullProfile; onSaved: (m: string) => void }) {
  const act = useAction();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [sent, setSent] = useState<EmailChangeSent | null>(null);
  const [code, setCode] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const codeLabel = useId();
  if (!sent)
    return (
      <Panel
        open={open}
        onClose={onClose}
        width="sm"
        title="Change email"
        description={`Now: ${p.maskedEmail ?? p.email ?? "none"}. We send a code to the new address; nothing changes until you enter it.`}
        busy={act.busy !== null}
        onSubmit={async () => {
          const r = await act.run<EmailChangeSent>("send", "POST", "/me/email-change", { newEmail: email.trim(), password: pw });
          if (r.ok) setSent(r.data);
        }}
        footer={<Footer onClose={onClose} busy={act.busy === "send"} label="Send code" />}
      >
        <FormError act={act} />
        <TextField label="New email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="adeola.okafor@yahoo.com" error={act.fields.newEmail} autoFocus />
        <TextField label="Your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="To confirm it is you." error={act.fields.password ?? (act.error?.error === "wrong_password" ? act.error.message : undefined)} />
      </Panel>
    );
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Enter the 6-digit code"
      description={`Sent to ${sent.maskedEmail}. It expires in 15 minutes. Check your spam folder too.`}
      busy={act.busy !== null}
      onSubmit={async () => {
        if (code.length !== 6) return act.setFields({ code: "Enter all 6 digits." });
        const r = await act.run<{ maskedEmail: string }>("verify", "POST", "/me/email-change/verify", { changeId: sent.changeId, code });
        if (r.ok) onSaved(`Email changed to ${r.data.maskedEmail}. Sign in with it from now on.`);
        else if (r.error.error === "expired") setSent(null);
        else setCode("");
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "verify"} label="Verify and change" />}
    >
      {info ? <Banner tone="info" title={info} /> : null}
      {act.error && act.error.error !== "wrong_code" ? <Banner tone="danger" title={act.error.message ?? "That did not work."} /> : null}
      <div className="flex flex-col gap-2">
        <p id={codeLabel} className="text-label text-ink">
          Code from the email
        </p>
        <OtpInput value={code} onChange={setCode} labelledBy={codeLabel} invalid={!!act.fields.code || act.error?.error === "wrong_code"} autoFocus />
        {act.fields.code || act.error?.error === "wrong_code" ? <p className="text-body-sm text-danger">{act.fields.code ?? act.error?.message}</p> : null}
        <button
          type="button"
          className="w-fit text-label text-brand hover:underline"
          onClick={async () => {
            const r = await act.run<EmailChangeSent>("resend", "POST", "/me/email-change/resend", { changeId: sent.changeId });
            if (r.ok) {
              setSent(r.data);
              setInfo(`We sent a new code to ${r.data.maskedEmail}.`);
            }
          }}
        >
          {act.busy === "resend" ? "Sending…" : "Send a new code"}
        </button>
      </div>
      <p className="text-body-sm text-ink-2">Your old address gets an email saying the email was changed.</p>
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14f password

function PasswordDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const act = useAction();
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const mismatch = f.confirmPassword && f.newPassword !== f.confirmPassword ? "The two passwords do not match." : undefined;
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Change password"
      description="Other browsers and phones are signed out. This one stays signed in."
      busy={act.busy !== null}
      onSubmit={async () => {
        if (mismatch) return act.setFields({ confirmPassword: mismatch });
        const r = await act.run("save", "POST", "/me/password", f);
        if (r.ok) onSaved("Password changed. Other devices are signed out.");
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "save"} label="Change password" />}
    >
      <FormError act={act} />
      <TextField label="Current password" type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} error={act.fields.currentPassword ?? (act.error?.error === "wrong_password" ? act.error.message : undefined)} autoFocus />
      <TextField label="New password" type="password" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} hint="At least 8 characters with a letter and a number." error={act.fields.newPassword} />
      <TextField label="Type the new password again" type="password" autoComplete="new-password" value={f.confirmPassword} onChange={(e) => setF({ ...f, confirmPassword: e.target.value })} error={act.fields.confirmPassword ?? mismatch} />
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14g recovery codes

function CodesDialog({ open, onClose, security, onMade }: { open: boolean; onClose: () => void; security: Security | null; onMade: () => void }) {
  const act = useAction();
  const [pw, setPw] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const rc = security?.recoveryCodes;
  if (codes)
    return (
      <Panel open={open} onClose={onClose} width="sm" title="Your new recovery codes" description="Write them down or print them now. We will not show them again." footer={<><Button type="button" variant="secondary" leadingIcon="print" onClick={() => window.print()}>Print</Button><Button type="button" onClick={onClose}>I have saved them</Button></>}>
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-subtle p-4 font-mono text-body-lg text-ink">
          {codes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <Banner tone="warning" title="Each code works once">Use one on the “Forgot password” page when you cannot open your email. Your old codes no longer work.</Banner>
      </Panel>
    );
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Recovery codes"
      description={rc ? `${rc.left} of ${rc.total} codes left, made ${formatDate(rc.createdAt.slice(0, 10))}. For safety we keep only a scrambled copy, so we cannot show them again.` : "Codes let you reset your password when you cannot open your email. Make them now and keep them somewhere safe."}
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run<{ codes: string[] }>("make", "POST", "/me/recovery-codes", { password: pw });
        if (r.ok) {
          setCodes(r.data.codes);
          onMade();
        }
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "make"} label={rc ? "Make new codes" : "Make codes"} />}
    >
      <FormError act={act} />
      {rc ? <Banner tone="info" title="Lost them?">Make new codes. The old ones stop working at once.</Banner> : null}
      <TextField label="Your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="To confirm it is you." error={act.fields.password ?? (act.error?.error === "wrong_password" ? act.error.message : undefined)} autoFocus />
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14j devices

function DevicesDialog({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const act = useAction();
  const [items, setItems] = useState<SignedInDevice[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = async () => {
    const r = await api<{ items: SignedInDevice[] }>("GET", "/me/sessions");
    setItems(r.ok ? r.data.items : []);
  };
  useEffect(() => {
    api<{ items: SignedInDevice[] }>("GET", "/me/sessions").then((r) => setItems(r.ok ? r.data.items : []));
  }, []);
  const others = (items ?? []).filter((d) => !d.current);
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Signed in on"
      description="If you see a device you do not know, sign it out and change your password."
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>
            Close
          </Button>
          {others.length ? (
            <Button
              type="button"
              variant="secondary"
              loading={act.busy === "others"}
              onClick={async () => {
                const r = await act.run<{ signedOut: number }>("others", "POST", "/me/sessions/sign-out-others");
                if (r.ok) {
                  setMsg(`Signed out ${r.data.signedOut} other device${r.data.signedOut === 1 ? "" : "s"}.`);
                  await load();
                  onChanged();
                }
              }}
            >
              Sign out others
            </Button>
          ) : null}
        </>
      }
    >
      {msg ? <Banner tone="success" title={msg} /> : null}
      <FormError act={act} />
      {!items ? (
        <p role="status" className="text-body text-ink-2">
          Loading…
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
          {items.map((d) => (
            <li key={d.id} className="flex items-center gap-3 p-3">
              <Icon name={/phone|android|iphone/i.test(d.device) ? "phone_iphone" : "computer"} className="text-icon" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-label text-ink">
                  {d.device}
                  {d.current ? " · this browser" : ""}
                </p>
                <p className="text-body-sm text-ink-2">
                  Signed in {formatWhen(d.signedInAt)}
                  {d.ip ? ` · ${d.ip}` : ""}
                </p>
              </div>
              {!d.current ? (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={act.busy === d.id}
                  onClick={async () => {
                    const r = await act.run(d.id, "DELETE", `/me/sessions/${encodeURIComponent(d.id)}`);
                    if (r.ok) {
                      setMsg(`${d.device} is signed out.`);
                      await load();
                      onChanged();
                    }
                  }}
                >
                  Sign out
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- address and next of kin (not drawn; small dialogs)

function AddressDialog({ open, onClose, p, onSaved }: { open: boolean; onClose: () => void; p: FullProfile; onSaved: (m: string) => void }) {
  const act = useAction();
  const [a, setA] = useState(p.address ?? { line: "", town: "", state: "" });
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Home address"
      description="Where you live, for the university's records."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run("save", "PATCH", "/student-profile", { address: a });
        if (r.ok) onSaved("Home address saved");
      }}
      footer={
        <>
          {p.address ? (
            <Button
              type="button"
              variant="ghost"
              loading={act.busy === "clear"}
              onClick={async () => {
                const r = await act.run("clear", "PATCH", "/student-profile", { address: null });
                if (r.ok) onSaved("Home address removed");
              }}
            >
              Remove
            </Button>
          ) : null}
          <Footer onClose={onClose} busy={act.busy === "save"} label="Save address" />
        </>
      }
    >
      <FormError act={act} />
      <TextField label="House number and street" value={a.line} maxLength={200} onChange={(e) => setA({ ...a, line: e.target.value })} placeholder="14 Oyemekun Road" error={act.fields["address.line"]} autoFocus />
      <TextField label="Town or city" value={a.town} maxLength={100} onChange={(e) => setA({ ...a, town: e.target.value })} placeholder="Akure" error={act.fields["address.town"]} />
      <SelectField label="State" value={a.state} onChange={(e) => setA({ ...a, state: e.target.value })} error={act.fields["address.state"]}>
        <option value="">Choose a state</option>
        {NG_STATES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </SelectField>
    </Panel>
  );
}

function KinDialog({ open, onClose, p, onSaved }: { open: boolean; onClose: () => void; p: FullProfile; onSaved: (m: string) => void }) {
  const act = useAction();
  const [k, setK] = useState(p.nextOfKin ?? { name: "", relationship: "", phone: "" });
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Next of kin"
      description="Someone the university can call in an emergency."
      busy={act.busy !== null}
      onSubmit={async () => {
        const r = await act.run("save", "PATCH", "/student-profile", { nextOfKin: k });
        if (r.ok) onSaved("Next of kin saved");
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "save"} label="Save next of kin" />}
    >
      <FormError act={act} />
      <TextField label="Full name" value={k.name} maxLength={150} onChange={(e) => setK({ ...k, name: e.target.value })} placeholder="Mrs Chioma Okafor" error={act.fields["nextOfKin.name"]} autoFocus />
      <TextField label="Relationship" value={k.relationship} maxLength={50} onChange={(e) => setK({ ...k, relationship: e.target.value })} placeholder="Mother" error={act.fields["nextOfKin.relationship"]} />
      <TextField label="Phone number" type="tel" value={k.phone} onChange={(e) => setK({ ...k, phone: e.target.value })} placeholder="0805 111 2233" error={act.fields["nextOfKin.phone"]} />
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14h photo

function PhotoDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (m: string) => void }) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="sm"
      title="Change photo"
      description="A clear photo of your face, like a passport photo. The ODeL office checks it before it replaces your current one, because invigilators use it on your exam slip."
      busy={busy}
      onSubmit={async () => {
        if (!blob) return setErr("Choose a photo first.");
        setBusy(true);
        setErr(null);
        const up = await sendFile("PHOTO", blob, "photo.jpg", "image/jpeg");
        if (!up.ok) {
          setBusy(false);
          return setErr(up.message);
        }
        const r = await api("POST", "/student-profile/photo", { key: up.key });
        setBusy(false);
        if (!r.ok) return setErr(r.error.fields?.key ?? r.error.message ?? "We could not send the photo. Try again.");
        onSaved("Photo sent · waiting for the ODeL office");
      }}
      footer={<Footer onClose={onClose} busy={busy} label="Send for approval" />}
    >
      {err ? <Banner tone="danger" title={err} /> : null}
      <label className="flex cursor-pointer flex-col items-center gap-3 rounded-lg border-2 border-dashed border-line-strong p-5 text-center hover:bg-subtle">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Your new photo, cropped to a square" className="size-40 rounded-full object-cover" />
        ) : (
          <Icon name="photo_camera" size={32} className="text-brand" />
        )}
        <span className="text-label text-brand">{preview ? "Choose another photo" : "Choose or take a photo"}</span>
        <span className="text-body-sm text-ink-2">JPG or PNG. We crop it to a square and make it smaller (under 200 KB) before sending.</span>
        <input
          type="file"
          accept="image/jpeg,image/png"
          capture="user"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (!/^image\/(jpeg|png)$/.test(f.type)) return setErr("Choose a JPG or PNG photo.");
            try {
              const b = await squarePhoto(f);
              if (b.size > 2 * 1024 * 1024) return setErr("The photo is over 2 MB. Choose a smaller one.");
              setErr(null);
              setBlob(b);
              setPreview(URL.createObjectURL(b));
            } catch {
              setErr("We could not read that photo. Choose another one.");
            }
          }}
        />
      </label>
    </Panel>
  );
}

// ---------------------------------------------------------------- L-14i correction

function CorrectionDialog({ open, onClose, onSaved, pending }: { open: boolean; onClose: () => void; onSaved: (m: string) => void; pending: (field: string) => ProfileRequest | undefined }) {
  const act = useAction();
  const [opts, setOpts] = useState<CorrectionFieldOption[]>([]);
  const [field, setField] = useState("");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [proof, setProof] = useState<{ key: string; fileName: string; contentType: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    api<CorrectionFieldOption[] | { items: CorrectionFieldOption[] }>("GET", "/student-profile/correction-fields").then((r) => {
      if (r.ok) setOpts(Array.isArray(r.data) ? r.data : r.data.items);
    });
  }, []);
  const cur = opts.find((o) => o.key === field);
  const waiting = field ? pending(field) : undefined;
  return (
    <Panel
      open={open}
      onClose={onClose}
      width="md"
      title="Ask for a correction"
      busy={act.busy !== null || uploading}
      onSubmit={async () => {
        if (!field) return act.setFields({ field: "Choose what is wrong." });
        if (!proof) return act.setFields({ proof: "Add a document that shows the right spelling (proof is required)." });
        const r = await act.run("send", "POST", "/student-profile/corrections", { field, requestedValue: value.trim(), note: note.trim() || null, proof });
        if (r.ok) onSaved("Request sent · the ODeL office will email you their decision");
      }}
      footer={<Footer onClose={onClose} busy={act.busy === "send"} label="Send request" />}
    >
      <FormError act={act} />
      <SelectField label="What is wrong" value={field} onChange={(e) => {
        setField(e.target.value);
        setValue("");
      }} error={act.fields.field}>
        <option value="">Choose…</option>
        {opts.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </SelectField>
      {waiting ? <Banner tone="info" title={`You already asked to correct this (${waiting.statusLabel.toLowerCase()})`}>Withdraw that request below the page first if you need to change it.</Banner> : null}
      {field ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="On record now" value={field === "DATE_OF_BIRTH" && cur?.current ? formatDate(cur.current) : (cur?.current || "Nothing")} readOnly disabled />
          {field === "GENDER" ? (
            <SelectField label="Should be" value={value} onChange={(e) => setValue(e.target.value)} error={act.fields.requestedValue}>
              <option value="">Choose…</option>
              <option value="F">Female</option>
              <option value="M">Male</option>
            </SelectField>
          ) : (
            <TextField label="Should be" type={field === "DATE_OF_BIRTH" ? "date" : "text"} value={value} maxLength={150} onChange={(e) => setValue(e.target.value)} error={act.fields.requestedValue} />
          )}
        </div>
      ) : null}
      <TextArea label="Anything else" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="My JAMB letter and birth certificate both say Okafor." hint={`${note.length} / 500`} error={act.fields.note} />
      <div className="flex flex-col gap-1">
        <p className="text-label text-ink">Proof (required)</p>
        {file ? (
          <div className="flex items-center gap-3 rounded-lg bg-subtle p-3">
            <Icon name={file.type === "application/pdf" ? "picture_as_pdf" : "image"} className="text-brand" />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate text-label text-ink">{file.name}</p>
              <p className="text-body-sm text-ink-2">{bytesLabel(file.size)}</p>
            </div>
            {uploading ? <Badge tone="info">Uploading</Badge> : proof ? <Badge tone="success">Uploaded</Badge> : <Badge tone="danger">Not uploaded</Badge>}
          </div>
        ) : null}
        <label className="inline-flex min-h-12 w-fit cursor-pointer items-center gap-2 rounded-md border-[1.5px] border-brand px-4 text-label text-brand hover:bg-brand-subtle md:min-h-10">
          <Icon name="upload_file" />
          {file ? "Choose another file" : "Add a file"}
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setFile(f);
              setProof(null);
              act.setFields({});
              setUploading(true);
              const type = f.type || "application/pdf";
              const up = await sendFile("PROOF", f, f.name, type);
              setUploading(false);
              if (up.ok) setProof({ key: up.key, fileName: f.name, contentType: type, size: f.size });
              else act.setFields({ proof: up.message });
            }}
          />
        </label>
        {act.fields.proof ? <p className="text-body-sm text-danger">{act.fields.proof}</p> : <p className="text-body-sm text-ink-2">A birth certificate, JAMB letter or passport page. PDF, JPG or PNG up to 5 MB.</p>}
      </div>
      <p className="text-body-sm text-ink-2">Your record changes only after the ODeL office approves. Exam slips and results then show the new details.</p>
    </Panel>
  );
}

// ---------------------------------------------------------------- my requests

/** Waiting requests, then the 3 most recent decided ones; "Show all requests (n)" opens the full list 10 at a time, newest first. */
function MyRequests({ requests, total, onChanged }: { requests: ProfileRequest[]; total: number; onChanged: (m: string) => void }) {
  const act = useAction();
  const [all, setAll] = useState<{ items: ProfileRequest[]; total: number; page: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  async function more(page: number) {
    setLoading(true);
    setLoadError(null);
    const r = await api<MyRequestList>("GET", `/student-profile/requests?size=10&page=${page}`);
    setLoading(false);
    if (!r.ok) return setLoadError(r.error.message ?? "We could not load your requests. Try again.");
    setAll((prev) => ({ items: [...(page === 0 ? [] : (prev?.items ?? [])), ...r.data.items], total: r.data.total, page }));
  }
  const shown = all ? all.items : requests;
  return (
    <section aria-labelledby="my-req" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id="my-req" className="flex-1 text-h4 text-ink">
          My requests to the ODeL office
        </h2>
        {all ? (
          <button type="button" onClick={() => setAll(null)} className="inline-flex min-h-12 items-center text-label text-brand hover:underline md:min-h-0">
            Show fewer
          </button>
        ) : null}
      </div>
      <FormError act={act} />
      <ul className="flex flex-col gap-3">
        {shown.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4 sm:flex-row sm:items-start">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="text-label-lg text-ink">
                {r.kind === "PHOTO" ? "New photo" : `${r.fieldLabel}: ${r.currentValue || "nothing"} → ${r.requestedValue || "nothing"}`}
              </p>
              <p className="text-body-sm text-ink-2">
                Sent {formatWhen(r.submittedAt)}
                {r.proof ? ` · proof ${r.proof.fileName} (${r.proof.sizeLabel})` : ""}
              </p>
              {r.decision ? (
                <p className="text-body-sm text-ink-2">
                  {r.statusLabel} by {r.decision.by} · {formatWhen(r.decision.at)}
                  {r.decision.note ? ` · “${r.decision.note}”` : ""}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={REQUEST_TONE_B3[r.status]}>{r.statusLabel}</Badge>
              {r.status === "PENDING" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={act.busy === r.id}
                  onClick={async () => {
                    const x = await act.run(r.id, "POST", `/student-profile/requests/${r.id}/withdraw`);
                    if (x.ok) onChanged("Request withdrawn");
                  }}
                >
                  Withdraw
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {loadError ? <p role="alert" className="text-body-sm text-danger">{loadError}</p> : null}
      {!all && total > requests.length ? (
        <Button variant="secondary" size="sm" className="w-fit" loading={loading} onClick={() => void more(0)}>
          {`Show all requests (${total})`}
        </Button>
      ) : null}
      {all && all.items.length < all.total ? (
        <Button variant="secondary" size="sm" className="w-fit" loading={loading} onClick={() => void more(all.page + 1)}>
          {`Show ${Math.min(10, all.total - all.items.length)} more`}
        </Button>
      ) : null}
      {all ? <p className="text-body-sm text-ink-2">{`Showing ${all.items.length} of ${all.total}, newest first`}</p> : null}
    </section>
  );
}

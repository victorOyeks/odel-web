// Mock implementation of the B0 API (ODEL_MOCK_API=1). It answers the same
// paths, status codes and bodies as docs/api-b0.md so every screen can be
// viewed without the Spring Boot API. State lives in memory on globalThis.
import type {
  AuditItem,
  NewTenant,
  Notification,
  PublicContext,
  Session,
  SessionStage,
  TenantListItem,
} from "@/lib/types";
import type { StaffSignIn } from "@/lib/types";
import { staffSignInLabel } from "@/lib/staff-sign-in";
import { normaliseHex, whiteTextPasses, contrast, formatRatio } from "@/lib/brand";
import { surfaceForHost, signInPath, safeNext } from "@/lib/host";
import {
  FIXED_HOSTS,
  PERSONAS,
  initials,
  nextStepsFor,
  platformContext,
  seedTenants,
  type MockTenant,
  type Persona,
} from "./data";
import { adminPerson, demoUni, emptyUni, type Uni } from "./b1-data";
import { academicRoute } from "./b1-academic";
import { peopleRoute } from "./b1-people";
import { studentSessionUser, studentsRoute } from "./b1-students";
import type { B1Ctx } from "./b1-util";
import { b2PlatformRoute, b2Route, withCentreMoves } from "./b2";
import { b3Route } from "./b3";
import { b4Route } from "./b4";
import { b5Route } from "./b5";
import { b6Route } from "./b6";
import { b7Route } from "./b7";
import { b11Route } from "./b11";
import { b10PlatformRoute, b10Route } from "./b10";
import { b9Route, type B9Who } from "./b9";
import { b8Route } from "./b8";

interface MockSession {
  id: string;
  persona: string;
  host: string; // first label of the host the session belongs to
  stage: SessionStage;
  activeRoleId: string | null;
  lastSeen: number;
  idleSeconds: number;
  wrongAttempts: number;
  backupLeft: number;
  /** Set for a student session (password sign-in, B1). */
  studentId?: string;
}

interface MockStore {
  tenants: MockTenant[];
  sessions: Map<string, MockSession>;
  audit: AuditItem[];
  uploads: Map<string, { type: string; body: ArrayBuffer }>;
  notifications: Notification[];
  remembered: Map<string, string>; // persona -> last active role
  b1: Map<string, Uni>; // host label -> academic and student data
}

const g = globalThis as unknown as { __odelMock?: MockStore };

function store(): MockStore {
  if (!g.__odelMock) {
    const tenants = seedTenants();
    g.__odelMock = {
      tenants,
      sessions: new Map(),
      uploads: new Map(),
      remembered: new Map(),
      b1: new Map(),
      notifications: [
        {
          id: "n1",
          type: "WELCOME",
          title: "Welcome to the ODeL portal",
          body: "Start with the setup checklist. Each step tells you what it needs.",
          link: "/staff/setup",
          createdAt: new Date(Date.now() - 3600_000).toISOString(),
          readAt: null,
        },
      ],
      audit: tenants.map((t, i) => ({
        id: `a-seed-${i}`,
        at: t.createdAt,
        actor: { fullName: "Chuka Obi", role: "Platform admin" },
        action: "TENANT_CREATED",
        summary: `Created ${t.name}; invited ${t.firstAdmin?.fullName ?? "the first admin"}`,
        tenant: { id: t.id, name: t.name },
        ip: "102.89.34.10",
      })),
    };
  }
  return g.__odelMock;
}

// ---------------------------------------------------------------- helpers

const json = (status: number, body: unknown, headers: HeadersInit = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const noContent = (headers: HeadersInit = {}) => new Response(null, { status: 204, headers });

const redirect = (location: string, cookies: string[] = []) => {
  const h = new Headers({ location });
  cookies.forEach((c) => h.append("set-cookie", c));
  return new Response(null, { status: 302, headers: h });
};

const err = (status: number, error: string, message?: string, extra: Record<string, unknown> = {}) =>
  json(status, { error, ...(message ? { message } : {}), ...extra });

function cookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  (req.headers.get("cookie") ?? "").split(";").forEach((part) => {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

const cookie = (name: string, value: string, opts: { httpOnly?: boolean; maxAge?: number } = {}) =>
  `${name}=${encodeURIComponent(value)}; Path=/; SameSite=Lax${opts.httpOnly ? "; HttpOnly" : ""}${
    opts.maxAge !== undefined ? `; Max-Age=${opts.maxAge}` : ""
  }`;

const hostLabel = (host: string) => host.split(":")[0].split(".")[0].toLowerCase();

function tenantForHost(host: string): MockTenant | null {
  const label = hostLabel(host);
  const found = store().tenants.find((t) => t.host === label);
  if (found) return found;
  const fixed = FIXED_HOSTS[label];
  if (fixed) {
    return {
      host: label,
      webAddress: `${label}.localhost`,
      createdAt: new Date().toISOString(),
      createdBy: null,
      firstAdmin: null,
      nextSteps: [],
      students: 0,
      centres: 0,
      ...fixed,
    } as MockTenant;
  }
  return null;
}

function context(host: string): PublicContext | null {
  if (surfaceForHost(host) === "console") return platformContext(true);
  const t = tenantForHost(host);
  if (!t) return null;
  return {
    kind: "UNIVERSITY",
    tenant: {
      id: t.id,
      slug: t.slug,
      name: t.name,
      shortName: t.shortName,
      primaryColor: t.branding.primaryColor,
      accentColor: t.branding.accentColor,
      logoUrl: t.branding.logoUrl,
      staffEmailDomain: t.staffEmailDomain,
      staffSignIn: t.staffSignIn,
      googleDomain: t.staffEmailDomain,
      status: t.status,
    },
    devSignIn: true,
  };
}

/** Console passwords in the mock (see consoleAuth). */
interface ConsoleMock {
  accounts: Map<string, { password: string | null; failed: number; lockedUntil: number; persona: string | null }>;
  flows: Map<string, { email: string; tries: number }>;
  tokens: Map<string, string>;
}

function consoleState(): ConsoleMock {
  const h = globalThis as unknown as { __odelConsole?: ConsoleMock };
  if (!h.__odelConsole) {
    h.__odelConsole = {
      accounts: new Map([
        ["chuka.obi@odel.dev", { password: "Console2026", failed: 0, lockedUntil: 0, persona: "provider" }],
        ["new.member@odel.dev", { password: null, failed: 0, lockedUntil: 0, persona: "provider-new" }],
        ["paused@odel.dev", { password: "Console2026", failed: 5, lockedUntil: Date.now() + 15 * 60_000, persona: "provider" }],
      ]),
      flows: new Map(),
      tokens: new Map(),
    };
  }
  return h.__odelConsole;
}

function personaOf(s: MockSession): Persona {
  return PERSONAS.find((p) => p.key === s.persona) ?? PERSONAS[0];
}

/** B1 data for a university host: Wesley comes set up for the demo (unless the seed is empty); the rest start on day one. */
function uniFor(host: string): Uni {
  const label = hostLabel(host);
  const st = store();
  let u = st.b1.get(label);
  if (!u) {
    const t = tenantForHost(host);
    const admin = { fullName: t?.firstAdmin?.fullName ?? "Ngozi Adebayo", email: t?.firstAdmin?.email ?? "ngozi.adebayo@wesleyuni.edu.ng" };
    if (label === "wesley" && process.env.ODEL_MOCK_SEED !== "empty") u = demoUni(admin);
    else {
      u = emptyUni();
      u.people.push(adminPerson(admin.fullName, admin.email));
    }
    st.b1.set(label, u);
  }
  return u;
}

function sessionBody(s: MockSession): Session {
  if (s.studentId) {
    const su = studentSessionUser(uniFor(s.host), s.studentId);
    return {
      stage: "SIGNED_IN",
      user: su?.user ?? { id: "u-student", fullName: "Student", email: "", initials: "S" },
      roles: [{ id: "r-student", role: "STUDENT", roleLabel: "Student", scopeType: "UNIVERSITY", scopeId: null, scopeLabel: su?.scopeLabel ?? "" }],
      activeRoleId: "r-student",
      idleTimeoutSeconds: s.idleSeconds,
      idleExpiresAt: new Date(s.lastSeen + s.idleSeconds * 1000).toISOString(),
    };
  }
  const p = personaOf(s);
  const t = tenantForHost(s.host);
  const user = p.user!(t);
  return {
    stage: s.stage,
    user: { id: `u-${p.key}`, ...user },
    roles: p.roles!(t),
    activeRoleId: s.activeRoleId,
    idleTimeoutSeconds: s.idleSeconds,
    idleExpiresAt: new Date(s.lastSeen + s.idleSeconds * 1000).toISOString(),
  };
}

function audit(s: MockSession | null, action: string, summary: string, tenant: MockTenant | null = null) {
  const actor = s ? sessionBody(s).user.fullName : null;
  const role = s ? sessionBody(s).roles.find((r) => r.id === s.activeRoleId)?.roleLabel ?? "" : "";
  store().audit.unshift({
    id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    actor: actor ? { fullName: actor, role } : null,
    action,
    summary,
    tenant: tenant ? { id: tenant.id, name: tenant.name } : null,
    ip: "127.0.0.1",
  });
}

const ALL_CODES = ["4827-1930", "5561-0284", "9013-7745", "2280-6619", "7734-1802", "6159-3307", "8842-5560", "3096-4471"];

function afterMfa(s: MockSession): void {
  const p = personaOf(s);
  const roles = p.roles!(tenantForHost(s.host));
  const remembered = store().remembered.get(p.key);
  if (roles.length === 1) {
    s.activeRoleId = roles[0].id;
    s.stage = "SIGNED_IN";
  } else if (remembered && roles.some((r) => r.id === remembered)) {
    s.activeRoleId = remembered;
    s.stage = "SIGNED_IN";
  } else {
    s.stage = "CHOOSE_ROLE";
  }
}

// ---------------------------------------------------------------- handler

export async function mockHandle(req: Request, host: string): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/v1/, "");
  const method = req.method.toUpperCase();
  const jar = cookies(req);
  const st = store();
  const surface = surfaceForHost(host);
  const setCookies: string[] = [];

  // CSRF: readable cookie, echoed in a header on every non-GET request.
  let xsrf = jar["XSRF-TOKEN"];
  if (!xsrf) {
    xsrf = crypto.randomUUID();
    setCookies.push(`XSRF-TOKEN=${xsrf}; Path=/; SameSite=Lax`);
  }
  const withCookies = (res: Response) => {
    setCookies.forEach((c) => res.headers.append("set-cookie", c));
    return res;
  };
  // (the B8 specs' dev sign-in is a plain call that sets the session cookie)
  const isBrowserNav = path.startsWith("/auth/google") || path.startsWith("/auth/microsoft") || (path.startsWith("/dev/") && path !== "/dev/assessments/mock/sign-in-student");
  // The exam hall (no session, the attempt token in X-Cbt-Token) and the mock's CBT dev calls need no CSRF header.
  if (method !== "GET" && method !== "HEAD" && !path.startsWith("/dev/storage/") && !path.startsWith("/cbt/hall/") && !path.startsWith("/dev/cbt/") && !path.startsWith("/dev/results/mock/") && !path.startsWith("/dev/academic/mock")) {
    if (!jar["XSRF-TOKEN"] || req.headers.get("x-xsrf-token") !== jar["XSRF-TOKEN"]) {
      return withCookies(err(403, "csrf", "Your page is out of date. Refresh and try again."));
    }
  }

  // Session lookup with idle expiry.
  let session: MockSession | null = null;
  const sid = jar["ODEL_SESSION"];
  if (sid) {
    const s = st.sessions.get(sid);
    if (s && s.host === hostLabel(host)) {
      if (Date.now() - s.lastSeen > s.idleSeconds * 1000) {
        st.sessions.delete(sid);
        audit(s, "SIGN_OUT", `${sessionBody(s).user.fullName} was signed out after 30 minutes without activity`);
      } else {
        session = s;
      }
    }
  }
  // Any call except GET /session resets the idle clock.
  if (session && !(method === "GET" && path === "/session")) session.lastSeen = Date.now();

  const signedOut = () => withCookies(err(401, "signed_out", "You were signed out. Sign in again to continue."));
  const requireSignedIn = () => (!session || session.stage !== "SIGNED_IN" ? signedOut() : null);
  const activeRole = () => (session ? sessionBody(session).roles.find((r) => r.id === session!.activeRoleId) : undefined);
  const forbidden = () => withCookies(err(403, "forbidden", "Your role cannot do this."));

  const res = await route();
  return isBrowserNav ? res : withCookies(res);

  async function route(): Promise<Response> {
    // ---- public
    if (method === "GET" && path === "/public/context") {
      const ctx = context(host);
      return ctx ? json(200, ctx) : err(404, "unknown_host", "This web address is not set up on ODeL.");
    }

    // ---- staff sign-in (browser navigation)
    if (method === "GET" && (path === "/auth/google/start" || path === "/auth/microsoft/start")) {
      const returnTo = safeNext(url.searchParams.get("returnTo"), surface === "console" ? "/" : "/staff");
      if (surface === "university" && tenantForHost(host)?.status === "SUSPENDED") {
        return redirect(`${signInPath(surface)}?error=university_suspended`);
      }
      // The console signs in with email and password (28 Nov 2026): Google and Microsoft are refused there.
      if (surface === "console") return redirect("/sign-in?error=wrong_method");
      const provider = path === "/auth/microsoft/start" ? "MICROSOFT" : "GOOGLE";
      const method_ = tenantForHost(host)?.staffSignIn ?? "GOOGLE";
      if (provider !== method_) return redirect(`${signInPath(surface)}?error=wrong_method`);
      return redirect(`/dev/mock-google?returnTo=${encodeURIComponent(returnTo)}${provider === "MICROSOFT" ? "&provider=microsoft" : ""}`);
    }
    if (path.startsWith("/auth/email-code/")) return emailCode();
    if (path.startsWith("/auth/console/")) return consoleAuth();
    if (method === "POST" && path === "/me/console-password") return consolePasswordChange();
    if (method === "GET" && path === "/dev/mock-sign-in") {
      const persona = PERSONAS.find((p) => p.key === url.searchParams.get("persona"));
      const returnTo = safeNext(url.searchParams.get("returnTo"), surface === "console" ? "/" : "/staff");
      if (!persona) return redirect(`${signInPath(surface)}?error=cancelled`);
      if (persona.error) {
        const email = persona.error === "wrong_domain" ? "f.bello@gmail.com" : "f.bello@wesleyuni.edu.ng";
        audit(null, "SIGN_IN_FAILED", `Sign-in refused for ${email} (${persona.error})`, tenantForHost(host));
        // Only wrong_domain names the account; not_linked never puts the email in the URL.
        const q = persona.error === "wrong_domain" ? `&email=${encodeURIComponent(email)}` : "";
        return redirect(`${signInPath(surface)}?error=${persona.error}${q}`);
      }
      const trusted = jar["ODEL_TRUST"] === persona.key;
      const s: MockSession = {
        id: crypto.randomUUID(),
        persona: persona.key,
        host: hostLabel(host),
        stage: persona.firstStage === "MFA_REQUIRED" && trusted ? "MFA_REQUIRED" : persona.firstStage ?? "MFA_REQUIRED",
        activeRoleId: null,
        lastSeen: Date.now(),
        idleSeconds: Number(url.searchParams.get("idle")) || 1800,
        wrongAttempts: 0,
        backupLeft: 8,
      };
      if (s.stage === "MFA_REQUIRED" && trusted) afterMfa(s);
      st.sessions.set(s.id, s);
      const via = url.searchParams.get("via") ?? (tenantForHost(host)?.staffSignIn === "MICROSOFT" && surface === "university" ? "Microsoft" : "Google");
      audit(s, "SIGN_IN", `${sessionBody(s).user.fullName} signed in with ${via}`, tenantForHost(host));
      if (surface === "university") {
        const b = sessionBody(s);
        uniFor(host).audit.unshift({
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          type: "SIGN_IN",
          action: "SIGN_IN",
          summary: `${b.user.fullName} signed in (${via}${s.stage === "MFA_SETUP" ? ", setting up two-step" : " and two-step code"})`,
          actor: { id: b.user.id, fullName: b.user.fullName, role: b.roles[0]?.role ?? null, roleLabel: b.roles[0]?.roleLabel ?? null },
          ip: "127.0.0.1",
        });
      }
      return redirect(`/auth/continue?next=${encodeURIComponent(returnTo)}`, [
        cookie("ODEL_SESSION", s.id, { httpOnly: true }),
      ]);
    }
    if (method === "GET" && (path === "/auth/google/callback" || path === "/auth/handoff")) {
      return redirect(`${signInPath(surface)}?error=expired`);
    }

    // ---- session
    if (method === "GET" && path === "/session") {
      return session ? json(200, sessionBody(session)) : signedOut();
    }
    if (method === "POST" && path === "/session/keepalive") {
      return session ? noContent() : signedOut();
    }
    if (method === "POST" && path === "/auth/sign-out") {
      if (session) {
        audit(session, "SIGN_OUT", `${sessionBody(session).user.fullName} signed out`, tenantForHost(host));
        st.sessions.delete(session.id);
      }
      return noContent({ "set-cookie": cookie("ODEL_SESSION", "", { httpOnly: true, maxAge: 0 }) });
    }

    // ---- two-step sign-in
    if (method === "POST" && path === "/auth/mfa/setup") {
      if (!session || session.stage !== "MFA_SETUP") return signedOut();
      const t = tenantForHost(host);
      const issuer = encodeURIComponent(t?.shortName ?? "ODeL Platform");
      const email = encodeURIComponent(sessionBody(session).user.email);
      return json(200, {
        secret: "JBSWY3DPEHPK3PXP",
        secretGrouped: "JBSW Y3DP EHPK 3PXP",
        otpauthUri: `otpauth://totp/${issuer}:${email}?secret=JBSWY3DPEHPK3PXP&issuer=${issuer}&digits=6&period=30`,
      });
    }
    if (method === "POST" && ["/auth/mfa/setup/confirm", "/auth/mfa/verify", "/auth/mfa/backup"].includes(path)) {
      const want: SessionStage = path === "/auth/mfa/setup/confirm" ? "MFA_SETUP" : "MFA_REQUIRED";
      if (!session || session.stage !== want) return signedOut();
      const body = (await req.json().catch(() => ({}))) as { code?: string; trustDevice?: boolean };
      const code = String(body.code ?? "").trim();
      const ok =
        path === "/auth/mfa/backup"
          ? /^\d{4}-?\d{4}$/.test(code) && code.replace("-", "") !== "00000000"
          : /^\d{6}$/.test(code) && code !== "000000";
      if (!ok) {
        session.wrongAttempts += 1;
        audit(session, "MFA_FAILED", `${sessionBody(session).user.fullName} entered a wrong code`, tenantForHost(host));
        if (session.wrongAttempts >= 3) {
          st.sessions.delete(session.id);
          return err(401, "too_many_attempts", "Too many wrong codes. Sign in again.");
        }
        return err(400, "wrong_code", "That code did not work.", { attemptsLeft: 3 - session.wrongAttempts });
      }
      session.wrongAttempts = 0;
      afterMfa(session);
      const extra: string[] = [];
      if (body.trustDevice) extra.push(cookie("ODEL_TRUST", session.persona, { httpOnly: true, maxAge: 30 * 86400 }));
      extra.forEach((c) => setCookies.push(c));
      if (path === "/auth/mfa/setup/confirm") {
        audit(session, "MFA_SET_UP", `${sessionBody(session).user.fullName} turned on two-step sign-in`, tenantForHost(host));
        return json(200, { backupCodes: ALL_CODES, session: sessionBody(session) });
      }
      if (path === "/auth/mfa/backup") {
        session.backupLeft -= 1;
        return json(200, { session: sessionBody(session), backupCodesLeft: session.backupLeft });
      }
      return json(200, sessionBody(session));
    }

    if (method === "POST" && path === "/me/active-role") {
      if (!session || (session.stage !== "CHOOSE_ROLE" && session.stage !== "SIGNED_IN")) return signedOut();
      const { roleAssignmentId } = (await req.json().catch(() => ({}))) as { roleAssignmentId?: string };
      const roles = sessionBody(session).roles;
      const r = roles.find((x) => x.id === roleAssignmentId);
      if (!r) return err(400, "invalid", "Choose one of your roles.", { fields: { roleAssignmentId: "Choose one of your roles." } });
      const switching = session.stage === "SIGNED_IN";
      session.activeRoleId = r.id;
      session.stage = "SIGNED_IN";
      st.remembered.set(session.persona, r.id);
      if (switching) audit(session, "ROLE_SWITCHED", `${sessionBody(session).user.fullName} switched to ${r.roleLabel}`, tenantForHost(host));
      return json(200, sessionBody(session));
    }

    // ---- B9 support and community (help, tickets, forums, groups; notification settings and templates)
    if (session && session.stage === "SIGNED_IN") {
      let who: B9Who | null = null;
      if (session.studentId) {
        const u = uniFor(host);
        const stu = u.students.find((x) => x.id === session.studentId);
        const centre = u.centres.find((c) => c.code === stu?.centreCode);
        if (stu) who = { role: "STUDENT", userId: stu.userId, name: `${stu.firstName} ${stu.surname}`, student: { id: stu.id, matricNumber: stu.matricNumber, centreId: centre?.id ?? "ce-akr", centreName: centre?.name ?? "Akure Study Centre" } };
      } else {
        const b = sessionBody(session);
        const r = activeRole();
        if (r) who = { role: r.role, userId: b.user.id, name: b.user.fullName };
      }
      const b9 = await b9Route({ req, url, path, method, who });
      if (b9) return b9;
    }

    // ---- notifications
    if (path.startsWith("/notifications")) {
      const denied = requireSignedIn();
      if (denied) return denied;
      if (method === "GET" && path === "/notifications") {
        return json(200, { items: st.notifications, page: 0, size: 20, total: st.notifications.length });
      }
      if (method === "GET" && path === "/notifications/unread-count") {
        return json(200, { count: st.notifications.filter((n) => !n.readAt).length });
      }
      if (method === "POST" && path === "/notifications/read-all") {
        st.notifications.forEach((n) => (n.readAt ??= new Date().toISOString()));
        return noContent();
      }
      const m = path.match(/^\/notifications\/([^/]+)\/read$/);
      if (method === "POST" && m) {
        const n = st.notifications.find((x) => x.id === m[1]);
        if (!n) return err(404, "not_found");
        n.readAt ??= new Date().toISOString();
        return noContent();
      }
    }
    if (path === "/push-tokens") return noContent();

    // ---- provider console
    if (path.startsWith("/platform/")) {
      const denied = requireSignedIn();
      if (denied) return denied;
      if (surface !== "console" || activeRole()?.role !== "SUPER_ADMIN") return forbidden();
      const b10 = await b10PlatformRoute(req, path, method, url, st.tenants.map((t) => ({ id: t.id, name: t.name, host: t.host ?? null })), sessionBody(session!).user.fullName, (tenantId, action, summary) =>
        audit(session, action, summary, st.tenants.find((t) => t.id === tenantId) ?? null),
      );
      if (b10) return b10;
      const demoSeed = process.env.ODEL_MOCK_SEED !== "empty";
      const b2 = await b2PlatformRoute(
        req,
        path,
        method,
        url,
        st.tenants.map((t) => ({ id: t.id, name: t.name, uni: t.host ? () => uniFor(`${t.host}.localhost`) : null, demo: demoSeed && t.host === "wesley" })),
        sessionBody(session!).user.fullName,
      );
      if (b2) return b2;
      return platform();
    }

    // ---- B10 dev: end a support view's time now (console)
    if (path.startsWith("/dev/support-views/")) {
      const denied = requireSignedIn();
      if (denied) return denied;
      if (surface !== "console" || activeRole()?.role !== "SUPER_ADMIN") return forbidden();
      return (await b10PlatformRoute(req, path, method, url, [], "", () => undefined)) ?? err(404, "not_found");
    }

    // ---- uploads (stand-in for the storage bucket)
    const stored = path.match(/^\/dev\/storage\/(.+)$/);
    if (stored && method === "PUT") {
      const up = stored;
      st.uploads.set(up[1], { type: req.headers.get("content-type") ?? "image/png", body: await req.arrayBuffer() });
      return new Response(null, { status: 200 });
    }
    const logo = stored;
    if (logo && method === "GET") {
      const f = st.uploads.get(logo[1]);
      return f ? new Response(f.body, { headers: { "content-type": f.type } }) : err(404, "not_found");
    }

    // ---- B1: academic setup, people & roles, audit, students, student accounts
    if (surface === "university" && tenantForHost(host)) {
      const signedInStaff = session && session.stage === "SIGNED_IN" && !session.studentId ? sessionBody(session) : null;
      const active = signedInStaff?.roles.find((r) => r.id === session!.activeRoleId);
      const t = tenantForHost(host)!;
      const ctx: B1Ctx = {
        req,
        url,
        path,
        method,
        uni: uniFor(host),
        tenant: { name: t.name, googleDomain: t.staffEmailDomain ?? t.googleDomain ?? "", portalUrl: t.portalUrl ?? `http://${host}` },
        staff: signedInStaff ? { id: signedInStaff.user.id, fullName: signedInStaff.user.fullName, email: signedInStaff.user.email, role: active?.role, roleLabel: active?.roleLabel ?? "" } : null,
        studentId: session?.studentId ?? null,
        uploads: st.uploads,
        signInStudent: (studentId, keep) => {
          const ns: MockSession = {
            id: crypto.randomUUID(),
            persona: "student",
            host: hostLabel(host),
            stage: "SIGNED_IN",
            activeRoleId: "r-student",
            lastSeen: Date.now(),
            idleSeconds: Number(url.searchParams.get("idle")) || 1800,
            wrongAttempts: 0,
            backupLeft: 0,
            studentId,
          };
          st.sessions.set(ns.id, ns);
          setCookies.push(cookie("ODEL_SESSION", ns.id, { httpOnly: true, ...(keep ? { maxAge: 12 * 3600 } : {}) }));
          return sessionBody(ns);
        },
        endStudentSessions: (studentId, exceptCurrent) => {
          for (const [k, v] of st.sessions) if (v.studentId === studentId && !(exceptCurrent && v === session)) st.sessions.delete(k);
        },
      };
      const demo = hostLabel(host) === "wesley" && process.env.ODEL_MOCK_SEED !== "empty";
      const rest = async (): Promise<Response | null> => {
        const b8 = await b8Route(ctx, { demo });
        if (b8) return b8;
        const b10 = await b10Route(ctx, { demo, tenantId: t.id });
        if (b10) return b10;
        const b7 = await b7Route(ctx, { demo });
        if (b7) return b7;
        const b6 = await b6Route(ctx, { demo });
        if (b6) return b6;
        const b5 = await b5Route(ctx, { demo });
        if (b5) return b5;
        const b4 = await b4Route(ctx, { demo });
        if (b4) return b4;
        const b3 = await b3Route(ctx, { demo });
        if (b3) return b3;
        const b2 = await b2Route(ctx, { demo, tenantId: t.id });
        if (b2) return b2;
        const out = (await academicRoute(ctx)) ?? (await peopleRoute(ctx)) ?? (await studentsRoute(ctx));
        const rec = method === "GET" ? path.match(/^\/students\/([^/]+)$/) : null;
        if (out && rec && out.status === 200) return json(200, withCentreMoves(ctx.uni, rec[1], await out.json()));
        return out;
      };
      // B11 answers its own paths, adds to a few earlier ones (semester status, registration states) and passes the rest on
      const out = await b11Route(ctx, rest);
      if (out) return out;
    }

    return err(404, "not_found", "Nothing here.");
  }

  /** Staff sign-in by emailed code (EMAIL_CODE universities). Mock codes: 000000 is wrong, 999999 has expired, any other works. */
  async function emailCode(): Promise<Response> {
    const t = tenantForHost(host);
    if (surface !== "university" || !t) return err(409, "wrong_method", "The provider console signs in with your email and password.");
    if (t.status === "SUSPENDED") return err(403, "university_suspended", `${t.name}'s portal is paused, so nobody can sign in at the moment. Contact the ODeL office for help.`);
    if (t.staffSignIn !== "EMAIL_CODE") return err(409, "wrong_method", `${t.name} staff sign in with ${t.staffSignInLabel}. Reload the sign-in page to continue.`);
    const flows = (g as unknown as { __odelCodes?: Map<string, { email: string; tries: number; returnTo: string }> }).__odelCodes ?? new Map();
    (g as unknown as { __odelCodes?: typeof flows }).__odelCodes = flows;
    const b = (await req.json().catch(() => ({}))) as { email?: string; returnTo?: string; flowId?: string; code?: string };
    const sent = (flowId: string, email: string) =>
      json(200, { flowId, email, codeSent: true, expiresInSeconds: 900, resendInSeconds: 60, sendsLeftThisHour: 4 });
    if (path === "/auth/email-code/start") {
      const email = (b.email ?? "").trim().toLowerCase();
      const domain = t.staffEmailDomain;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err(400, "invalid", "Enter your work email.", { fields: { email: `Enter your work email, for example name@${domain}.` } });
      if (!email.endsWith(`@${domain}`)) {
        const m = `${email} is not a ${t.name} address. Use your @${domain} work email.`;
        return err(400, "wrong_domain", m, { fields: { email: m } });
      }
      const id = crypto.randomUUID();
      flows.set(id, { email, tries: 0, returnTo: safeNext(b.returnTo ?? null, "/staff") });
      return sent(id, email);
    }
    const flow = flows.get(b.flowId ?? "");
    if (!flow) return err(410, "expired", "This took too long. Enter your work email again.");
    if (path === "/auth/email-code/resend") return err(429, "resend_too_soon", "Wait 60 seconds before asking for another code.", { retryInSeconds: 60 });
    const code = String(b.code ?? "");
    if (code === "999999") return err(410, "code_expired", "That code has expired. Send a new one.");
    if (code === "000000" || !/^\d{6}$/.test(code)) {
      flow.tries += 1;
      if (flow.tries >= 3) {
        flow.tries = 0;
        return err(400, "new_code_sent", `That code was wrong three times, so we sent a new one to ${flow.email}. Use the newest email.`, { resendInSeconds: 60, expiresInSeconds: 900 });
      }
      const left = 3 - flow.tries;
      return err(400, "wrong_code", `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left before we send a new one.`, { attemptsLeft: left });
    }
    flows.delete(b.flowId!);
    return json(200, { next: `/api/v1/dev/mock-sign-in?persona=admin-new&via=${encodeURIComponent("an emailed code")}&returnTo=${encodeURIComponent(flow.returnTo)}` });
  }

  /**
   * The console's email-and-password sign-in and "Set your password / Forgot password" (mock). Accounts:
   * chuka.obi@odel.dev (password Console2026, authenticator set up: two-step next) and new.member@odel.dev (no password yet:
   * set it, then the authenticator set-up). paused@odel.dev is already paused. Codes: 000000 wrong, 999999 expired, others work.
   * Unknown addresses get the same answers as real ones.
   */
  async function consoleAuth(): Promise<Response> {
    if (surface !== "console") return err(404, "unknown_host", "This sign-in is only on the provider console.");
    const m = consoleState();
    const b = (await req.json().catch(() => ({}))) as {
      email?: string; password?: string; returnTo?: string; flowId?: string; code?: string; token?: string; confirmPassword?: string;
    };
    const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
    const account = (e: string) => {
      let a = m.accounts.get(e);
      if (!a) {
        a = { password: null, failed: 0, lockedUntil: 0, persona: null };
        m.accounts.set(e, a);
      }
      return a;
    };
    const paused = (a: { lockedUntil: number }) =>
      err(423, "locked", "Too many wrong passwords. Sign-in is paused for 15 minutes. You can set a new password now with Forgot password? instead.", {
        retryAt: new Date(a.lockedUntil).toISOString(),
        retryInSeconds: Math.max(1, Math.round((a.lockedUntil - Date.now()) / 1000)),
      });
    const open = (persona: string, returnTo: string, via: string) => {
      const s: MockSession = {
        id: crypto.randomUUID(), persona, host: hostLabel(host), stage: persona === "provider-new" ? "MFA_SETUP" : "MFA_REQUIRED",
        activeRoleId: null, lastSeen: Date.now(), idleSeconds: 1800, wrongAttempts: 0, backupLeft: 8,
      };
      st.sessions.set(s.id, s);
      setCookies.push(cookie("ODEL_SESSION", s.id, { httpOnly: true }));
      audit(s, "SIGN_IN", `${sessionBody(s).user.fullName} passed the first step (${via})`);
      return json(200, { next: `/auth/continue?next=${encodeURIComponent(safeNext(returnTo, "/"))}` });
    };
    if (method === "GET" && path === "/auth/console/password-rules") {
      return json(200, { minLength: 8, hint: "At least 8 characters, with a letter and a number.", rules: [
        { key: "length", label: "At least 8 characters" }, { key: "letter", label: "At least one letter" }, { key: "number", label: "At least one number" },
      ] });
    }
    if (path === "/auth/console/sign-in") {
      const email = (b.email ?? "").trim().toLowerCase();
      if (!emailOk(email)) return err(400, "invalid", "Enter your work email.", { fields: { email: "Enter your work email, for example name@oyeksglobal.com." } });
      if (!b.password) return err(400, "invalid", "Enter your password.", { fields: { password: "Enter your password." } });
      const a = account(email);
      if (a.lockedUntil > Date.now()) return paused(a);
      if (a.lockedUntil) { a.lockedUntil = 0; a.failed = 0; }
      if (!a.password || a.password !== b.password) {
        a.failed += 1;
        audit(null, "SIGN_IN_FAILED", `Console sign-in refused for ${email} (wrong_password)`);
        if (a.failed >= 5) {
          a.lockedUntil = Date.now() + 15 * 60_000;
          audit(null, "SIGN_IN_PAUSED", `Console sign-in paused for 15 minutes for ${email} after five wrong passwords`);
          return paused(a);
        }
        const left = 5 - a.failed;
        return err(401, "wrong_password", `The email or password is not right. ${left} ${left === 1 ? "try" : "tries"} left before sign-in pauses for 15 minutes. First time here, or forgot your password? Choose Forgot password? to set a new one.`, { attemptsLeft: left });
      }
      a.failed = 0;
      return open(a.persona ?? "provider", b.returnTo ?? "/", "a password");
    }
    const sent = (flowId: string, email: string) => json(200, { flowId, email, codeSent: true, expiresInSeconds: 900, resendInSeconds: 60, sendsLeftThisHour: 4 });
    if (path === "/auth/console/password/start") {
      const email = (b.email ?? "").trim().toLowerCase();
      if (!emailOk(email)) return err(400, "invalid", "Enter your work email.", { fields: { email: "Enter your work email, for example name@oyeksglobal.com." } });
      const id = crypto.randomUUID();
      m.flows.set(id, { email, tries: 0 });
      return sent(id, email);
    }
    if (path === "/auth/console/password/complete") {
      const email = m.tokens.get(b.token ?? "");
      if (!email) return err(410, "expired", "This took too long. Enter your work email again.");
      const p = b.password ?? "";
      const fields: Record<string, string> = {};
      if (p.length < 8) fields.password = "Use at least 8 characters.";
      else if (!/[A-Za-z]/.test(p)) fields.password = "Add at least one letter.";
      else if (!/\d/.test(p)) fields.password = "Add at least one number.";
      else if (p !== b.confirmPassword) fields.confirmPassword = "The two passwords do not match.";
      if (Object.keys(fields).length) return err(400, "weak_password", Object.values(fields)[0], { fields });
      const a = account(email);
      a.password = p;
      a.failed = 0;
      a.lockedUntil = 0;
      m.tokens.delete(b.token!);
      for (const [id, s] of st.sessions) if (s.host === "console" && sessionBody(s).user.email === email) st.sessions.delete(id);
      return open(a.persona ?? (email === "chuka.obi@odel.dev" ? "provider" : "provider-new"), b.returnTo ?? "/", "a new password");
    }
    const flow = m.flows.get(b.flowId ?? "");
    if (!flow) return err(410, "expired", "This took too long. Enter your work email again.");
    if (path === "/auth/console/password/resend") return err(429, "resend_too_soon", "Wait 60 seconds before asking for another code.", { retryInSeconds: 60 });
    const code = String(b.code ?? "");
    if (code === "999999") return err(410, "code_expired", "That code has expired. Send a new one.");
    if (code === "000000" || !/^\d{6}$/.test(code)) {
      flow.tries += 1;
      if (flow.tries >= 3) {
        flow.tries = 0;
        return err(400, "new_code_sent", `That code was wrong three times, so we sent a new one to ${flow.email}. Use the newest email.`, { resendInSeconds: 60, expiresInSeconds: 900 });
      }
      const left = 3 - flow.tries;
      return err(400, "wrong_code", `That code is not right. ${left} ${left === 1 ? "try" : "tries"} left before we send a new one.`, { attemptsLeft: left });
    }
    m.flows.delete(b.flowId!);
    const token = crypto.randomUUID();
    m.tokens.set(token, flow.email);
    return json(200, { token, expiresInSeconds: 1800 });
  }

  /** Settings › Your password (mock): the current password must match; other console sessions of the person end. */
  async function consolePasswordChange(): Promise<Response> {
    const denied = requireSignedIn();
    if (denied) return denied;
    if (surface !== "console") return forbidden();
    const b = (await req.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string; confirmPassword?: string };
    const email = sessionBody(session!).user.email;
    const a = consoleState().accounts.get(email);
    const p = b.newPassword ?? "";
    if (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) return err(400, "weak_password", "Use at least 8 characters, with a letter and a number.", { fields: { newPassword: "Use at least 8 characters, with a letter and a number." } });
    if (p !== b.confirmPassword) return err(400, "weak_password", "The two passwords do not match.", { fields: { confirmPassword: "The two passwords do not match." } });
    if (!a || a.password !== b.currentPassword) return err(401, "wrong_password", "That is not your current password. 4 tries left before sign-in pauses for 15 minutes.", { fields: { currentPassword: "That is not your current password. 4 tries left before sign-in pauses for 15 minutes." }, attemptsLeft: 4 });
    if (p === a.password) return err(400, "same_password", "Your new password must be different from the current one.", { fields: { newPassword: "Your new password must be different from the current one." } });
    a.password = p;
    let ended = 0;
    for (const [id, s] of st.sessions) if (id !== session!.id && s.host === "console" && sessionBody(s).user.email === email) { st.sessions.delete(id); ended++; }
    audit(session, "PASSWORD_CHANGED", `${sessionBody(session!).user.fullName} changed the console password`);
    return json(200, { otherSessionsEnded: ended });
  }

  async function platform(): Promise<Response> {
    if (method === "GET" && path === "/platform/tenants") {
      // B10 SA-01: search on name, short name or slug; status chips with counts; newest first; paged.
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const status = url.searchParams.get("status") ?? "ALL";
      if (!["ALL", "SETTING_UP", "LIVE", "SUSPENDED"].includes(status)) return err(400, "invalid", "Choose a status: setting up, live or suspended.");
      const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);
      const size = Math.min(200, Math.max(1, Number(url.searchParams.get("size") ?? 25) || 25));
      const found = st.tenants.filter((t) => !q || `${t.name} ${t.shortName} ${t.slug}`.toLowerCase().includes(q));
      const counts = { SETTING_UP: 0, LIVE: 0, SUSPENDED: 0 } as Record<string, number>;
      found.forEach((t) => (counts[t.status] = (counts[t.status] ?? 0) + 1));
      const all = found.filter((t) => status === "ALL" || t.status === status).sort((a, z) => z.createdAt.localeCompare(a.createdAt));
      const items: TenantListItem[] = all.slice(page * size, page * size + size).map((t) => ({
        id: t.id,
        name: t.name,
        shortName: t.shortName,
        slug: t.slug,
        webAddress: t.webAddress,
        status: t.status,
        students: t.students,
        centres: t.centres,
        createdAt: t.createdAt,
        firstAdmin: t.firstAdmin
          ? { fullName: t.firstAdmin.fullName, email: t.firstAdmin.email, accepted: t.firstAdmin.accepted }
          : null,
      }));
      return json(200, { items, page, size, total: all.length, counts });
    }
    if (method === "GET" && path === "/platform/tenants/address-available") {
      const web = (url.searchParams.get("webAddress") ?? "").toLowerCase();
      const slug = (url.searchParams.get("slug") ?? "").toLowerCase();
      const webOwner = st.tenants.find((t) => (t.webAddress ?? "").toLowerCase() === web);
      const slugOwner = st.tenants.find((t) => t.slug === slug || t.host === slug);
      return json(200, {
        webAddress: webOwner
          ? { available: false, message: `${web} is already used by ${webOwner.name}` }
          : { available: true },
        slug: slugOwner ? { available: false, message: `${slug} is already used by ${slugOwner.name}` } : { available: true },
      });
    }
    if (method === "POST" && path === "/platform/logo-uploads") {
      const b = (await req.json().catch(() => ({}))) as { fileName?: string; contentType?: string; size?: number };
      if (!["image/svg+xml", "image/png"].includes(b.contentType ?? "")) {
        return err(400, "invalid", "Use an SVG or PNG file.", { fields: { file: "Use an SVG or PNG file." } });
      }
      if ((b.size ?? 0) > 2 * 1024 * 1024) {
        return err(400, "invalid", "The logo must be 2 MB or smaller.", { fields: { file: "The logo must be 2 MB or smaller." } });
      }
      const key = `logos/${crypto.randomUUID()}-${(b.fileName ?? "logo").replace(/[^a-z0-9.-]/gi, "_")}`;
      return json(200, {
        key,
        uploadUrl: `/api/v1/dev/storage/${key}?expires=${Date.now() + 600_000}&sig=mock`,
        method: "PUT",
        headers: { "Content-Type": b.contentType },
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      });
    }
    if (method === "GET" && path === "/platform/logo-uploads/preview") {
      const key = url.searchParams.get("key") ?? "";
      return st.uploads.has(key) ? json(200, { url: `/api/v1/dev/storage/${key}?sig=mock` }) : err(404, "not_found");
    }
    if (method === "POST" && path === "/platform/tenants") {
      const b = (await req.json().catch(() => ({}))) as Partial<NewTenant>;
      const fields: Record<string, string> = {};
      const need = (v: string | undefined, f: string, msg: string) => {
        if (!v || !v.trim()) fields[f] = msg;
      };
      need(b.name, "name", "Enter the university’s full name");
      need(b.shortName, "shortName", "Enter a short name");
      const domain = (b.staffEmailDomain ?? (b as { googleDomain?: string }).googleDomain ?? "").replace(/^@/, "").toLowerCase();
      need(domain, "staffEmailDomain", "Enter the staff email domain: the part after @ in staff work emails, for example wesleyuni.edu.ng.");
      if (b.staffSignIn && !["GOOGLE", "MICROSOFT", "EMAIL_CODE"].includes(b.staffSignIn)) fields.staffSignIn = "Choose how staff sign in: Google Workspace, Microsoft 365 or Email code.";
      need(b.firstAdmin?.fullName, "firstAdmin.fullName", "Enter the first admin’s name");
      need(b.firstAdmin?.email, "firstAdmin.email", "Enter the first admin’s email");
      if (b.slug && !/^[a-z][a-z0-9-]{1,30}$/.test(b.slug)) fields.slug = "Use 2–31 lowercase letters, numbers or dashes, starting with a letter";
      if (!b.slug) fields.slug = "Enter a short address";
      if (b.firstAdmin?.email && domain && !b.firstAdmin.email.toLowerCase().endsWith(`@${domain}`)) {
        fields["firstAdmin.email"] = `Use their @${domain} work email: staff sign in with an address on the staff email domain.`;
      }
      if (Object.keys(fields).length) return err(400, "invalid", "Check the highlighted fields.", { fields });
      const primary = normaliseHex(b.branding?.primaryColor ?? "") ?? "";
      if (!primary || !whiteTextPasses(primary)) {
        return err(422, "contrast", "The main colour fails the readability check.", {
          fields: {
            primaryColor: `White text on ${primary || b.branding?.primaryColor} is ${formatRatio(contrast("#FFFFFF", primary || "#FFFFFF"))}; it needs 4.5 : 1`,
          },
        });
      }
      if (b.webAddress && st.tenants.some((t) => (t.webAddress ?? "").toLowerCase() === b.webAddress!.toLowerCase())) return err(409, "web_address_taken", "That web address is taken.");
      if (st.tenants.some((t) => t.slug === b.slug)) return err(409, "slug_taken", "That short address is taken.");
      const t: MockTenant = {
        id: crypto.randomUUID(),
        host: b.slug!,
        portalUrl: `http://${b.slug}.localhost:3000`,
        platformUrl: `http://${b.slug}.localhost:3000`,
        customDomain: null,
        name: b.name!,
        shortName: b.shortName!,
        slug: b.slug!,
        webAddress: b.webAddress ? b.webAddress.toLowerCase() : null,
        staffEmailDomain: domain,
        staffSignIn: b.staffSignIn ?? "GOOGLE",
        staffSignInLabel: staffSignInLabel(b.staffSignIn ?? "GOOGLE"),
        googleDomain: domain,
        status: "SETTING_UP",
        createdAt: new Date().toISOString(),
        createdBy: { fullName: session ? sessionBody(session).user.fullName : "Chuka Obi" },
        branding: {
          primaryColor: primary,
          accentColor: normaliseHex(b.branding?.accentColor ?? "") ?? "#C27808",
          logoUrl: b.branding?.logoKey ? `/api/v1/dev/storage/${b.branding.logoKey}?sig=mock` : null,
          readabilityPassed: true,
        },
        firstAdmin: {
          fullName: b.firstAdmin!.fullName,
          email: b.firstAdmin!.email,
          invitedAt: new Date().toISOString(),
          accepted: false,
          acceptedAt: null,
        },
        nextSteps: [],
        students: 0,
        centres: 0,
      };
      st.tenants.push(t);
      audit(session, "TENANT_CREATED", `Created ${t.name}; invited ${t.firstAdmin!.fullName}`, t);
      return json(201, { ...detail(t) });
    }
    const one = path.match(/^\/platform\/tenants\/([^/]+)(\/resend-invitation)?$/);
    if (one) {
      const t = st.tenants.find((x) => x.id === one[1]);
      if (!t) return err(404, "not_found", "We could not find that university.");
      if (method === "GET" && !one[2]) return json(200, detail(t));
      if (method === "PATCH" && !one[2]) {
        const b = (await req.json().catch(() => ({}))) as { staffSignIn?: StaffSignIn; webAddress?: string };
        if (b.staffSignIn !== undefined) {
          if (!["GOOGLE", "MICROSOFT", "EMAIL_CODE"].includes(b.staffSignIn)) {
            return err(400, "invalid", "Some details need fixing.", { fields: { staffSignIn: "Choose how staff sign in: Google Workspace, Microsoft 365 or Email code." } });
          }
          if (b.staffSignIn !== t.staffSignIn) {
            audit(session, "STAFF_SIGN_IN_CHANGED", `Changed ${t.name}'s staff sign-in from ${t.staffSignInLabel} to ${staffSignInLabel(b.staffSignIn)}`, t);
            t.staffSignIn = b.staffSignIn;
            t.staffSignInLabel = staffSignInLabel(b.staffSignIn);
          }
        }
        if (b.webAddress !== undefined) t.webAddress = b.webAddress || null;
        return json(200, detail(t));
      }
      if (method === "POST" && one[2]) {
        if (t.firstAdmin) t.firstAdmin.invitedAt = new Date().toISOString();
        audit(session, "INVITATION_RESENT", `Resent the invitation to ${t.firstAdmin?.fullName}`, t);
        return noContent();
      }
    }
    if (method === "GET" && path === "/platform/audit") {
      const tenantId = url.searchParams.get("tenantId");
      const page = Number(url.searchParams.get("page") ?? 0);
      const size = 20;
      const all = st.audit.filter((a) => !tenantId || a.tenant?.id === tenantId);
      return json(200, { items: all.slice(page * size, page * size + size), page, size, total: all.length });
    }
    return err(404, "not_found");
  }
}

function detail(t: MockTenant) {
  const { host: _host, students: _s, centres: _c, ...rest } = t;
  void _host;
  void _s;
  void _c;
  return { ...rest, nextSteps: nextStepsFor(t) };
}

export { PERSONAS, initials };

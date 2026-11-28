# QA script · B0 Platform base (dev)

## Purpose

This script tests **phase B0**, the base every later phase builds on. It covers:

- the **provider console**: the platform team signs in with **email and password, then the authenticator code** (since
  28 Nov 2026; Google is not used on the console), sets or resets the password by emailed code, and adds a university;
- **adding a university**: details, branding with the readability check, review and create, and the result;
- the university's **own address** (its platform address works at once) and the **invitation email** to its first admin;
- the **first admin's sign-in**: Google (the dev stand-in), two-step setup with a QR code, 8 backup codes, and the empty
  **setup checklist** in the university's colours;
- **the staff sign-in method per university** (section 11): Google Workspace, Microsoft 365 (dev stand-in) or a code emailed to
  the work address, and changing it later;
- **sessions**: signing out, signing in with a code or a backup code, three wrong codes, trusting a computer, the idle warning;
- **universities kept apart**: one university's staff cannot see or enter another's;
- a university's **own domain** (optional): the DNS record to add, Check now, live;
- the **audit trail**;
- **phone and tablet** sizes.

Everything you do writes to the shared dev database. Name what you create **QA …** (section 10 says how it is cleaned up).

## Links

- Provider console: https://odel-console-dev.oyeksglobal.com
- Wesley University (test university): https://wesley.odel-dev.oyeksglobal.com/staff/sign-in
- A university you create: `https://<short address>.odel-dev.oyeksglobal.com/staff/sign-in`
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract this follows: `docs/api-b0.md` in odel-backend · Figma: 03 Staff Web, pages D1 (W-01 to W-10, S-01 to S-04) and D10 (SA-01 to SA-09)

## Accounts

| Who | Where | Email | Two-step |
|---|---|---|---|
| Chuka Obi, platform admin | Provider console | `chuka.obi@oyeksglobal.com` (password: the owner sets it with "Set your password"; ask the project owner) | Shared test key: ask the project owner |
| Ngozi Adebayo, Wesley's ODeL admin | Wesley portal | `ngozi.adebayo@wesleyuni.edu.ng` | Shared test key: ask the project owner |
| Your test university's first admin | Its portal | `yourname+qa1@gmail.com` (your own Gmail) | You set it up in section 3 |

Use a separate browser profile or private window per person, so you can stay signed in as Chuka while testing the admin.

## Before you start

- Reload the page (Ctrl/Cmd + R) if you are told a new version was deployed.
- A code from the authenticator works **once**. If a code is refused right after you used it, wait for the next one (up to 30 s).
- Three wrong codes in a row end the sign-in on purpose; start again from the sign-in page.
- Staff are signed out after **30 minutes** without activity; a warning appears at 28 minutes.

## 1 · Provider console sign-in (Chuka)

The console signs in with **email and password, then the 6-digit code from the authenticator app**. There is no Google button
on the console. The code emails go to the real `@oyeksglobal.com` inbox on dev.

**The sign-in page**

1. **Do:** open the console. **Expect:** "Sign in to the console" with **Email**, **Password** (with a show/hide eye),
   **Forgot password?**, **Sign in**, the note "After your password you confirm it is you with the 6-digit code from your
   authenticator app.", **First time here? Set your password**, and under the card "Platform team only. Every sign-in is
   recorded." **No Google button, and the word "university" appears nowhere on the page** (including the left panel).
2. **Do:** Sign in with both boxes empty. **Expect:** "Enter your work email, for example name@oyeksglobal.com." under Email.
   Type an email, leave Password empty, Sign in. **Expect:** "Enter your password."
3. **Do:** open `https://odel-console-dev.oyeksglobal.com/api/v1/auth/google/start` (an old Google bookmark). **Expect:** back on
   the sign-in page with "The console now signs in with your email and password".

**First time with a password (Chuka has no password until he sets one)**

4. **Do:** First time here? Set your password. **Expect:** "Set your password", an Email box and **Email me a code**.
5. **Do:** type `someone-not-on-the-team@oyeksglobal.com` → Email me a code. **Expect:** "Check your email: If … is on the
   platform team, we have sent it a 6-digit code" (exactly the same as for a real account; no email arrives). Use a different email.
6. **Do:** type `chuka.obi@oyeksglobal.com` → Email me a code. **Expect:** the same screen; within a minute an email
   "Your ODeL console code: 123456" arrives, saying the code works for 15 minutes. "You can ask for a new code in 0:59" counts down.
7. **Do:** type `000000` → Continue. **Expect:** "That code is not right. 2 tries left before we send a new one."
8. **Do:** type the code from the email → Continue. **Expect:** "Choose your password", step 3 of 3, with the rules ticking as you
   type (at least 8 characters, a letter, a number).
9. **Do:** type `short` in both boxes → Save and continue. **Expect:** the rules message under New password; nothing saved.
10. **Do:** a good password in both boxes → Save and continue. **Expect:** "Enter your 6-digit code" (W-03): **his existing
    authenticator is kept**, no new set-up. An email "Your ODeL console password was set" arrives.
11. **Do:** on W-03 check *Trust this computer for 30 days* is **unticked** and *Use a backup code instead* is there. Type `000000`
    → Verify. **Expect:** "That code did not work. You have 2 tries left."
12. **Do:** the code from the authenticator → Verify. **Expect:** **Universities** (SA-01).

**Wrong passwords and the 15-minute pause (use a private window)**

13. **Do:** sign out; sign in with Chuka's email and a wrong password. **Expect:** under Password: "The email or password is not
    right. 4 tries left before sign-in pauses for 15 minutes. …" Type an address that is not on the team with any password:
    **Expect:** exactly the same kind of message (the page never says whether an address is on the team).
14. **Do:** four more wrong passwords for Chuka. **Expect:** an orange "Sign-in is paused for 15 minutes" box saying until when,
    with **Set a new password**; the Sign in button is greyed out. Even the right password is refused until the time shown.
15. **Do:** Set a new password → code → new password → authenticator code. **Expect:** signed in; the pause is cleared.
16. **Do:** Forgot password? from the sign-in page. **Expect:** the same three steps titled "Forgot your password?".

**Changing the password signs other browsers out**

17. **Do:** sign in as Chuka in two browsers (A and B). In A: **Settings** (bottom of the menu) → Your password → current
    password, a new one twice → Change password. **Expect:** "Password changed. We signed you out of 1 other browser."; an email
    "Your ODeL console password was changed". In B, click anything: **Expect:** signed out.
18. **Do:** wrong current password. **Expect:** "That is not your current password. … tries left …" under Current password.
    The same password as now: **Expect:** "Your new password must be different from the current one."

**Inviting a new platform team member** (no team screen in the console yet: only the first platform admin of an empty
platform is invited automatically). The invitation email "You have been added to the ODeL provider console" links to "Set your
password" with the address filled in; after the password the new member sets up the authenticator and saves 8 backup codes.

## 2 · Add a university (Chuka · SA-02 to SA-05b)

1. **Do:** Add a university. **Expect:** Step 1 of 4 · Details, all fields empty.
2. **Do:** Next: branding with nothing filled in. **Expect:** each required field says what is missing; you stay on step 1.
3. **Do:** fill in: Full name `QA University 1`, Short name `QA ODeL`, Own web address `odl.qa.test`, Short address `wesley`,
   First admin `QA Admin`, email `yourname+qa1@gmail.com`, Staff email domain `gmail.com`, Staff sign-in left on
   **Google Workspace** (it is chosen by default) → Next.
   **Expect:** Own web address: "Use a real domain the university controls; test domains like .test or example.com can never be reached".
4. **Do:** clear Own web address → Next. **Expect:** Short address: already used by another university (Wesley).
5. **Do:** Short address `qa1` → Next. **Expect:** step 2 · Branding. The Short address hint showed the platform address
   `qa1.odel-dev.oyeksglobal.com`.
6. **Do:** Main colour `#F5D76E`. **Expect:** "Text on it is hard to read (1.x : 1)"; you cannot go on.
7. **Do:** Main colour `#0F6E6E`, Accent `#E07A2E`, upload a square PNG or SVG logo under 2 MB. **Expect:** "reads well",
   the preview shows the colours and logo. Try a 3 MB file or a JPG: refused with a clear message.
7b. **Expect** on step 1: the field is called **Staff email domain** with the hint "Staff sign in with their work email on this
   domain, for example …", and **Staff sign-in** offers three cards: Google Workspace, Microsoft 365, Email code (any email
   provider, e.g. Zoho). Nothing says "Staff Google domain" any more.
8. **Do:** Next: rules and payments. **Expect:** step 3 says the defaults are used for now and the university's admin sets
   them later. **Do:** Next: review. **Expect:** every value you entered; Own web address "None yet · can be added later".
9. **Do:** Back, change something, Next again. **Expect:** your other entries are kept.
10. **Do:** Create the university. **Expect:** "QA University 1 is set up", created now by Chuka Obi. Next steps:
    ✓ created with its own data · ✓ Live at `https://qa1.odel-dev.oyeksglobal.com` · ⌛ Invitation emailed to QA Admin;
    waiting for the first sign-in · ⌛ completes the setup checklist.
11. **Do:** Add a university again with Short address `qa1`. **Expect:** refused, already used.

## 3 · The first admin gets in (your Gmail · W-01 to W-10)

1. **Do:** open your inbox. **Expect:** within a few minutes, "You are invited to QA University 1's ODeL staff portal" from
   *QA ODeL* `<no-reply@oyeksglobal.com>`, with a link to `https://qa1.odel-dev.oyeksglobal.com/staff/sign-in`. Check spam
   if it is not there.
2. **Do:** open the link. **Expect:** the staff sign-in page in teal and orange with your logo; "Use your @gmail.com Google account".
3. **Do:** Continue → Use another email → `someone@yahoo.com`. **Expect:** refused: not a university account (wrong domain).
4. **Do:** Continue → Use another email → `nobody+x@gmail.com`. **Expect:** refused: the Google account you chose is not on the staff list.
5. **Do:** Continue → choose **QA Admin**. **Expect:** "Set up two-step sign-in" (W-04) with a QR code and the key in groups of four.
6. **Do:** scan the QR with your phone; type a wrong code → Turn on. **Expect:** refused with tries left.
7. **Do:** type the code from the app → Turn on. **Expect:** "Save your backup codes" (W-05): 8 codes like `4827-1930`,
   Download and Print. Download them; they are shown only once.
8. **Do:** I've saved them — continue. **Expect:** the setup checklist (W-10) in your colours: 9 steps, none done; steps 8 and 9
   locked ("Finish steps 1–7 first"); the bell shows 1 new item (the welcome). Every other menu item opens an honest
   "coming in a later phase" page.
9. **Do:** in the console (Chuka), open QA University 1. **Expect:** first admin *accepted*.

## 4 · Signing out and in (your test admin · S-01 to S-04, W-03)

1. **Do:** Sign out (bottom of the menu). **Expect:** "Sign out?" asks to confirm and reminds you to close the browser on a
   shared computer. **Do:** Sign out. **Expect:** sign-in page with "You signed out".
2. **Do:** sign in again (Continue → QA Admin). **Expect:** "Enter your 6-digit code", *Trust this computer* unticked.
3. **Do:** Use a backup code instead → enter one of your codes → Verify. **Expect:** the setup checklist.
4. **Do:** sign out, sign in, and use **the same** backup code. **Expect:** refused.
5. **Do:** switch to the app code; enter three wrong codes. **Expect:** after the third, back on the sign-in page with
   "Too many wrong codes".
6. **Do:** sign in with the right code and tick **Trust this computer for 30 days**. **Expect:** the checklist.
   **Do:** sign out and in again. **Expect:** no code asked on this browser. In a different browser the code is asked.
7. **Do:** leave the portal untouched for 28 minutes. **Expect:** "Are you still there?" with a 2-minute countdown.
   *Stay signed in* keeps you in; letting it run out signs you out with "You were signed out".

## 5 · Universities kept apart

1. **Do:** signed in as your test admin, open the console address. **Expect:** the console sign-in page; you are not signed in there.
2. **Do:** open Wesley's sign-in and try `yourname+qa1@gmail.com`. **Expect:** refused (Wesley staff use @wesleyuni.edu.ng).
3. **Do:** open `https://nothing-here.odel-dev.oyeksglobal.com`. **Expect:** "This web address is not set up"; tab title
   "Not set up · ODeL".
4. **Do:** open `https://qa1.odel-dev.oyeksglobal.com/` (no /staff). **Expect:** the student portal's "opens soon" page in
   your colours (students sign in from phase B1).
5. **Do (if you hold Ngozi's key):** sign in to Wesley as Ngozi. **Expect:** Wesley's checklist, crest and navy; nothing of QA University 1.

## 6 · A university's own domain (optional · console)

Only the project owner can add a real DNS record. Without one you can still test the waiting state.

1. **Do:** open QA University 1 → **Web addresses**. **Expect:** Platform address `qa1.odel-dev.oyeksglobal.com` (opens the
   portal) and "University's own domain · optional" with *No own domain*.
2. **Do:** enter `odl.qa.example.com` → Save. **Expect:** refused (test domains can never be reached).
3. **Do:** enter a real domain you do not control, e.g. `odl.qa-university-test.com.ng` → Save. **Expect:** *Waiting for DNS
   record*, with the record to add: CNAME, that name, pointing to `qa1.odel-dev.oyeksglobal.com`.
4. **Do:** Check now. **Expect:** "No DNS record for … yet" or "points to …, not to the platform"; last checked time updates.
5. **Do:** Remove. **Expect:** back to *No own domain*; invitation links keep using the platform address.
6. **With the owner:** after they add a real CNAME (DNS only), Check now. **Expect:** *DNS found · issuing certificate*, then
   within about 2 minutes *Live*; the domain opens the portal over https; invitation emails now use it.

## 7 · Branding changes and the invitation (console)

1. **Do:** on QA University 1, Resend invitation (only while not yet accepted; use a second test university to see it).
   **Expect:** "Invitation emailed to … again"; a second email arrives.
2. **Do:** open https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails. **Expect:** the invitations you caused, status *SENT*,
   with the platform address link.

## 8 · Audit trail (Chuka · SA-09)

1. **Do:** Audit trail. **Expect:** newest first: *Created QA University 1; invited QA Admin*, the admin's sign-ins with the method
   ("Google and a two-step code", "… a backup code", "… a trusted browser"), *Three wrong two-step codes …*, sign-outs,
   *Sign-in refused for someone@yahoo.com (wrong_domain)*; each with time, university and IP.
   For **ODeL Platform** (the console itself): *Chuka Obi signed in (a password and a two-step code)*, *Console sign-in refused
   for … (wrong_password)*, *Console sign-in paused for 15 minutes …*, *Set-password code emailed …*, *… set a console password /
   reset the console password …*, *… changed the console password; 1 other session(s) ended*.
2. **Do:** filter by QA University 1. **Expect:** only its entries.

## 9 · Phone and tablet

Repeat a few steps at 390 px (phone) and 768 / 1024 px (tablet), or on real devices:

1. Sign-in page: a slim coloured header with the logo above the card; nothing cut off; buttons at least thumb-sized.
2. Dev "Choose an account" page and the two-step screens: usable with one hand; the code boxes accept paste.
3. Setup checklist and the console's Universities list: the menu becomes a drawer (menu button top left); tables become cards;
   no sideways scrolling.

## 10 · Clean up

There is no "delete university" in the console. When you are done, send the project owner the short addresses you created
(`qa1`, `qa2`, …); they are removed on dev with everything that belongs to them. Delete your downloaded backup codes.

## 11 · Staff sign-in methods: Microsoft 365 and email code (console + your Gmail)

Each university chooses how its staff prove who they are; the authenticator two-step follows every method. On dev,
Microsoft is the stand-in page (like Google's) until the platform's Microsoft app is registered.

**Microsoft 365**

1. **Do:** add `QA University 2` (short address `qa2`, staff email domain `gmail.com`, first admin `yourname+qa2@gmail.com`),
   choose **Microsoft 365** on step 1, and create it. **Expect:** review shows "Staff sign-in · Microsoft 365"; the university
   page has a **Staff sign-in** card showing Microsoft 365.
2. **Do:** open the invitation email. **Expect:** "Sign in with your Microsoft work account (your @gmail.com address) here:";
   the word Google does not appear.
3. **Do:** open `https://qa2.odel-dev.oyeksglobal.com/staff/sign-in`. **Expect:** "Use your @gmail.com Microsoft account",
   one button **Continue with Microsoft**, no Google button; "After Microsoft, you confirm it is you with a 6-digit code".
4. **Do:** Continue with Microsoft. **Expect:** "Choose an account" tagged *Development sign-in · Microsoft stand-in*, with
   "Microsoft work account email" for another address.
5. **Do:** type `someone@yahoo.com`. **Expect:** back on sign-in: not a university account (wrong domain).
   **Do:** type `nobody+x@gmail.com`. **Expect:** "The Microsoft account you chose is not on the staff list".
6. **Do:** choose QA Admin. **Expect:** two-step set-up (W-04) exactly as in section 3; then the checklist.
7. **Do:** open `https://qa2.odel-dev.oyeksglobal.com/api/v1/auth/google/start`. **Expect:** back on sign-in with "This
   university signs staff in another way".

**Email code (any email provider)**

8. **Do:** add `QA University 3` (`qa3`, domain `gmail.com`, first admin `yourname+qa3@gmail.com`) with **Email code**.
   **Expect:** the invitation says "Sign in with a code sent to your work email (your @gmail.com address) here:".
9. **Do:** open qa3's staff sign-in. **Expect:** a **Work email** box and **Email me a code**; no Google or Microsoft button.
10. **Do:** enter `someone@yahoo.com`. **Expect:** "someone@yahoo.com is not a QA University 3 address. Use your @gmail.com work
    email." under the box.
11. **Do:** enter `yourname+nobody@gmail.com` (not on the staff list). **Expect:** "Check your email · If … is a staff account at
    QA University 3, we have sent it a 6-digit code" and a 1-minute wait before *Send a new code*: **exactly the same** as for a
    real staff member. No email arrives (check the dev email log too). The audit trail shows *Sign-in refused … (not_linked, Email code)*.
12. **Do:** Use a different email → `yourname+qa3@gmail.com`. **Expect:** the same screen; within a minute an email
    "Your QA University 3 staff sign-in code: 123456".
13. **Do:** type a wrong code twice. **Expect:** "That code is not right. 2 tries left …", then "1 try left …".
    **Do:** a third wrong code. **Expect:** "That code was wrong three times, so we sent a new one …" and a second email.
14. **Do:** type the first (old) code. **Expect:** refused. **Do:** type the newest code. **Expect:** two-step set-up (W-04), then
    the checklist. The audit trail says "signed in (an emailed code and a new two-step code)".
15. **Do:** sign out; ask for a code; wait more than 15 minutes; type it. **Expect:** "That code has expired. Send a new one."
16. **Do:** ask for codes 5 times within an hour (wait a minute between). **Expect:** the 6th is refused: "You have asked for 5
    codes in the last hour. Try again in … minutes". The same happens for an address that is not on the staff list.
17. **Do:** as the qa3 admin, People & roles → Invite `yourname+qa3b@gmail.com`. **Expect:** the invite dialog says "They sign in
    with a code sent to their work email"; their invitation email says the same. Suspend that person, then try to sign in as
    them. **Expect:** the sign-in page shows the same "Check your email" screen; their inbox gets "You cannot sign in … your
    staff account is suspended" and no code.

**Changing the method later (console)**

18. **Do:** open QA University 2 → Staff sign-in → **Change** → Email code → Save. **Expect:** "Change to Email code?" explains
    that staff keep their accounts, roles and authenticator; **Change sign-in** saves it with "Saved …".
19. **Do:** sign in to qa2 as QA Admin with an emailed code. **Expect:** "Enter your 6-digit code" (W-03), not a new set-up: the
    same account and authenticator.
20. **Do:** Audit trail, QA University 2. **Expect:** "Changed QA University 2's staff sign-in from Microsoft 365 to Email code".
21. **Do:** at 390 px, repeat steps 9–14 and 18. **Expect:** the code boxes, the three method cards and the change dialog fit the
    screen without sideways scrolling.

## Defects

Note each one with: the step number, the account, what you did, what you expected, what you saw, the time, and the page
address. A screenshot helps but is not required.

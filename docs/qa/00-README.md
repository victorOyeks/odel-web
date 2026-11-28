# QA scripts: test in this order

Dev site: university portals at `https://<short address>.odel-dev.oyeksglobal.com` (Wesley: https://wesley.odel-dev.oyeksglobal.com) ·
provider console: https://odel-console-dev.oyeksglobal.com · API docs: https://odel-api-dev.oyeksglobal.com/swagger-ui.html

**Scope.** The scripts set the order and the main flows; they are not the limit of the testing. Cover each area beyond them too:
positive and negative scenarios and any edge cases you find, such as empty or invalid input, the wrong role, another
university's data, repeated or cancelled actions, and refreshing or going back in the middle of a flow.

**Sign-in on dev.** Each university chooses how its staff sign in: Google Workspace, Microsoft 365 or a code emailed to the
work address. There is no real Google or Microsoft sign-in on dev yet: "Continue with university Google account" and
"Continue with Microsoft" open a page titled **Choose an account** that stands in for them (tagged *Google stand-in* or
*Microsoft stand-in*): pick a person or type an email. Email codes are real emails. Everything after the first step (the
two-step code, sessions, roles) is the real thing.

**Two-step codes.** Every staff account uses an authenticator app (Google Authenticator, Microsoft Authenticator, Authy). Ask
the project owner for the shared test accounts' setup keys and backup codes; they are never written in this repository.
Accounts you create yourself (section 2 of script 01) you set up with your own phone.

**Emails are real.** Invitations go out through Brevo from `no-reply@oyeksglobal.com`. Use addresses you can read, ideally
Gmail plus-addresses (`yourname+anything@gmail.com` all arrive in one inbox). Never use a real university's staff address.
Addresses on test domains (`.test`, `example.com`) are recorded as *Not sent: test address* and never sent.

| # | Script | What it covers | Status |
|---|---|---|---|
| 01 | `01-b0-platform-base.md` | B0 Platform base: provider console sign-in (email and password, set or reset by emailed code, 15-minute pause after five wrong passwords, change password signs other browsers out, authenticator code), adding a university (details, branding with the readability check, review, create), its platform address and invitation email, the first admin's sign-in with two-step setup and backup codes, the empty setup checklist, signing out and in (backup code, three wrong codes, trust this computer), universities kept apart, own domains (DNS record, Check now, live), audit trail, phone and tablet sizes; staff sign-in per university (Google Workspace, Microsoft 365, email code: wrong domain, same answer for unknown addresses, wrong and expired codes, rate limit, suspended) and changing the method | Ready |
| 02 | `02-b1-setup-and-students.md` | B1 Set up a session and let students in: the setup checklist from real data, sessions and semesters, faculties, departments and programmes (one by one and by CSV with a row report), course catalogue, study centres and rooms, People & roles (invite, bulk invite, roles, suspend, two-step reset), staffing, grading rules with weight and band checks, student import with a row report and history, add a student, welcome emails (wording, test, send, delivery report), student activation by matric and emailed code, sign-in lockout and suspension, password reset, Home, the university's audit log, phone sizes and keyboard | Ready |
| 03 | `03-b2-pay-and-register.md` | B2 Pay and register: the provider's fee, split and settlement account (verify, confirm, masked), Add a university step 3, the student's fee card in every state with Paystack's charge, paying by card, transfer and USSD with Paystack test mode (declined, closed, expired, confirming, coming back), receipt and payment history, paid twice and reversed, course registration (not open, fee block, live unit counter, over and under the limits, review, slip PDF, slip check), late registration with a document, course changes, approvals by the coordinator and the ODeL office, payments and registration reports, rules, carry-overs, moving a student to another centre, the settlement report, phone sizes and keyboard | Ready |
| 04 | `04-b3-teach-and-learn.md` | B3 Teach and learn and My profile: the lecturer's courses, empty course and copy from last session, weeks and open dates, uploads (resumable video, slides converted to PDF, too big and wrong files), links and pages, the item menu (rename, hide, move, reorder, replace, upload again, delete), announcements to all, inactive or chosen students, progress and CSV; the student's courses, course, week, closed and empty states, the video player (360p default, sizes, audio only, speed, resume, done at 90%), PDF, slides, link and page; My profile (phone, email with a code, password, recovery codes and their use on Forgot password, devices, address, next of kin, photo and corrections); the ODeL office's profile requests and the record's Changes; data use, phone sizes and keyboard | Ready |

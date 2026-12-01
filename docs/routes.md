# Routes (B0 Platform base, B1 Set up a session and let students in, B2 Pay and register, B3 Teach and learn, B4 Live classes, B5 Exams and CBT, B6 Results, B7 Centres and dashboards, B11 Close the semester)
# Routes (B0 Platform base, B1 Set up a session and let students in, B2 Pay and register, B3 Teach and learn, B4 Live classes, B5 Exams and CBT, B6 Results, B7 Centres and dashboards, B10 Full operations)
# Routes (B0 Platform base, B1 Set up a session and let students in, B2 Pay and register, B3 Teach and learn, B4 Live classes, B5 Exams and CBT, B6 Results, B7 Centres and dashboards, B9 Support and community)
# Routes (B0 Platform base, B1 Set up a session and let students in, B2 Pay and register, B3 Teach and learn, B4 Live classes, B5 Exams and CBT, B6 Results, B7 Centres and dashboards, B8 Assessments)

Figma files: **03 Staff Web** `JTrDKm6sW4Zc3xLtiF5Abn`, **02 Student Web** `oYPXI3kMCgPu5ZKDhehy7J`, **01 Student Mobile** `BdgcGOz6MmsQAdQ3JcOiwK`, **00 Design System** `JS7iHUa012ezAnsVeuQKjd`.

Status: **Built** = matches the frame and talks to the contract; **Adapted** = built, with a deliberate difference noted; **Placeholder** = honest holding page until a later phase.

## University host (e.g. `wesley.localhost:3000`)

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/` (signed out) | M-01 Welcome: Activate my account / Sign in | 02 · D1 flow A M-01 | Built (paused university: "portal is paused") |
| `/` (student signed in) | Home: fee card (P-01 not paid, P-01e confirming "do not pay again", P-01b paid → Register now, E-07 paid twice, E-08 reversed) with Paystack's charge, "Your semester" (registration, courses, exams), details | 02 · D2 50:932 | Adapted: P-01c "moved centre" shows the new centre only (no student-facing move in the API) |
| `/payments` | P-11 Payments: this semester's fee card and every attempt | 02 · D2 P-11 | Built |
| `/payments/pay` | P-02 choose card / transfer / USSD (4 banks), summary with the charge; paid → Payments, confirming → that payment | 02 · D2 P-02 | Built |
| `/payments/{id}` | P-03 finish on checkout, P-04 transfer (timer), P-04b USSD, P-05 confirming (polls Check), P-06 received, P-07 declined, P-08 closed, expired, E-07b refund, E-08 reversed | 02/01 · D2 | Built |
| `/payments/return?reference=` (or `trxref=`) | Back from Paystack: asks the API, never marks anything paid | — | Built |
| `/payments/{id}/receipt` | P-10 receipt with Download PDF and Print | 02 · D2 P-10 | Built |
| `/registration` | R-01 not open, R-08 fee not paid, confirming, late needed / waiting, B10 late approved, R-02/R-03/R-03b/R-04 choose and review, R-05b registered (slip PDF, code), my requests (R-07, R-07b, R-09c/d/e) with cancel | 02 · D2 17:674 | Built |
| `/registration/late` | R-06 late request with a document (C30 file row) | 02 · D2 R-06 | Built |
| `/registration/change` | R-09 / R-09b course change with the live counter | 02 · D2 R-09 | Built |
| `/verify?code=` | Public slip check | — | Built |
| `/more` | Phone "More" tab: every menu item | — | Built |
| `/staff/payments` | A-01 cards, live search, filters, Export; fee and masked account read-only | 03 · D2 20:479 | Adapted: no "Reported" card (no problem reports in the API) |
| `/staff/payments/students/{id}` | A-02 one student's fee, attempts, refunds, reversal, receipts | 03 · D2 20:865 | Adapted: no manual confirmation (owner: only Paystack confirms) |
| `/staff/registration` | A-07 report: cards, filters, live search, Export; tabs Students / Approvals / Rules / Carry-overs | 03 · D2 244:7343 | Built |
| `/staff/registration/students/{id}` | A-07b one student's registration, slip, history, requests, carry-overs | 03 · D2 244:7463 | Built |
| `/staff/registration/requests` | A-03 queue + A-03c detail, A-03b decline box (own box per kind), A-03e ODeL office queue | 03 · D2 184:5654 | Built |
| `/staff/registration/rules` | A-05 / A-05b / A-05c | 03 · D2 21:751 | Built |
| `/staff/registration/carry-overs` | Carry-overs per student, add, remove, CSV import | — | Adapted: find a student first (the API lists one student at a time) |
| `/staff/students?student=` | W-22b + A-06 Move to another centre (dialog, told / not told, scheduled moves, cancel) | 03 · D2 21:979 | Built (B24: opened from the record) |
| `/sign-in` | M-08 Sign in (matric or email + password, keep me signed in), E-04 wrong password, E-05 locked with the time, E-06 suspended, S-02 signed out | 02/01 · D1 flow B, C | Built |
| `/activate`, `/activate?matric=…` | M-02 matric (or email) → M-03 6-digit code (resend wait, M-03b wrong code, E-03 can't access this email) → M-04 password with live rules → M-05 privacy notice → M-06 check your details; E-01 not found, E-02 already active, no email, too many codes | 02/01 · D1 flow A | Adapted: M-06 centre and email read-only (API allows only the phone) |
| `/reset-password`, `?login=…&sent=1` | M-09 → M-03R code → M-11 new password ("Save and sign in") | 02/01 · D1 flow B | Adapted: M-10 "We'll email you a code" is folded into M-09 (the API sends the code on start, so the masked email is shown on the code screen) |
| `/exams`, `/results`, … | Student menu destinations | — | Placeholder; inside the student shell when signed in ("… opens soon") |
| `/courses` | L-03 My courses: registered courses this semester with progress and the current week; not registered → Registration | 02 · D3 L-03 27:690 | Built |
| `/courses/{offeringId}` (`?tab=announcements\|about`) | L-04 course page: progress, Continue, weeks (closed weeks "Opens Mon 7 Dec"), announcements, about; E-11 empty | 02 · D3 L-04 27:936 | Adapted: Live classes, Assessments and Forum tabs left out (later phases) |
| `/courses/{offeringId}/weeks/{weekId}` | L-05 week: note, items with their data cost, This week; E-16 not open; empty week | 02 · D3 L-05 27:1148 | Adapted: no "Download this week" (offline downloads are V1) |
| `/courses/{offeringId}/items/{itemId}` | L-06/L-07/L-08 video player (360p default, quality sizes, audio only, speed, resume, heartbeats), E-10 preparing/failed, L-09 PDF and slides, audio, L-05b link, L-09b page | 02 · D3 L-06 29:855, L-09 29:1096, L-05b 165:5447, L-09b 165:5667 | Adapted: quality chips under the player instead of the L-07 sheet; the PDF opens in the browser's viewer or inline after showing its size |
| `/` (Home) | L-01b Continue where you stopped (newest unfinished video or audio) | 02 · D3 L-01 27:434 | Built |
| `/profile` | L-14 My profile with L-14b phone, L-14d/e email with a code, L-14f password, L-14g recovery codes (shown once), L-14h photo (waits for the ODeL office), L-14i correction with proof, L-14j devices; home address and next of kin; my requests | 02 · L-14 88:2689, L-14b 88:2443, L-14i 88:4133 | Adapted: photo needs approval; address and next of kin added (not drawn); recovery codes not viewable again |
| `/reset-password?recovery=1` | Use a recovery code (M-10/E-03 link) → new password | — | Built (not drawn) |
| `/staff/teaching` | T-01 My courses (lecturer); Course content for the ODeL office, director, management; Course progress for coordinators | 03 · D3 T-01 32:477 | Adapted: no live class line (Live classes has its own menu item) |
| `/staff/teaching/{offeringId}` | T-02 overview, T-02b empty with T-06 copy last session's course, T-06b set open dates | 03 · D3 T-02 32:753, T-02b 271:26243 | Built |
| `/staff/teaching/{offeringId}/content?week=` | T-03 weeks and items, T-03d add week, T-03g edit week, T-03b link, T-03c page, T-03e item menu (rename, hide T-03k, move T-03m, replace T-03l, upload again, delete T-03f), T-04/T-04b upload panel (TUS to Bunny, resumable) | 03 · D3 T-03 32:955, T-04 32:1201 | Adapted: ↑ ↓ buttons instead of drag to reorder (keyboard and phone friendly); no "Notify students when items are ready" switch (not in the API) |
| `/staff/teaching/{offeringId}/students` | T-07 progress (chips, live search, CSV), T-07b one student (side panel) | 03 · D3 T-07 34:1161 | Built |
| `/staff/teaching/{offeringId}/announcements` | T-05 compose and sent list with edit; T-05b inactive students (`?audience=INACTIVE`); chosen students | 03 · D3 T-05 34:746, T-05b 256:9720 | Adapted: email box instead of SMS (no SMS in the API); no scheduling or drafts |
| `/staff/teaching/{offeringId}/settings` | T-08 outline and objectives | 03 · D3 T-08 | Built |
| `/live-classes` (`?from=YYYY-MM-DD`) | C-01 this week: seven day columns (phone: the days with classes), previous / next week, Today; an empty week shows the next class | 02 · D4 C-01 40:383 | Adapted: no "Add all to my calendar" (no calendar file in the API) |
| `/live-classes?tab=all` (`&when=past`) | C-01b all classes, upcoming / past, with attendance and Watch | 01 · D4 C-01b 208:953 | Built |
| `/live-classes?tab=recordings` (`&courseId=`) | C-05 recordings: published ones open the B3 player; being prepared and not recorded (E-20) greyed | 02 · D4 C-05 41:833 | Built |
| `/live-classes/{classId}` | C-02 class: Lagos time, Join off until 10 minutes before with a countdown, C-03/C-04 Join sheet ("Join as Adeola Okafor 24/0153", copy name, open the meeting), E-21 the meeting does not open, E-17 cancelled, E-18 moved, E-19 after the end (attendance and recording), E-20 not recorded | 02 · D4 C-02 40:652, C-04 40:980, E-17 41:1528, E-18 41:1684, E-20 41:1993 | Adapted: no "Remind me" switch or "Add to my calendar" (reminders always go; no calendar file in the API) |
| `/classes` | Old address of the Classes tab | — | Redirects to `/live-classes` |
| `/` (Home) | C-07 live now / next class with Join, missed class with Watch the recording | 02 · D4 C-07 41:1357 | Built |
| `/staff/live-classes` (`?tab=past\|attendance&courseId=&q=`) | LC-01 upcoming (Start at class time, LC-01c), LC-01b past with attendance and recording, LC-07 attendance by student; Google Meet card (connect, connected, expired: LC-02b); LC-02 schedule side sheet (live preview of dates, LC-02c clash with "Use 6:30 pm", Google not connected, paste a link); `?google=connected\|error&reason=` after connecting | 03 · D4 LC-01 50:483, LC-01b 233:40119, LC-02 52:604, LC-02c 50:1449, LC-07 52:2055 | Adapted: course chips instead of a course column; attendance by student is a tab (not a separate page) |
| `/staff/live-classes/{classId}` | LC-03 class: link with Copy, students told and reminders, note; Edit (LC-02d), Move (LC-04, LC-04c this and later by weekday, LC-04d clash), Cancel with a message, Put back on (LC-03d); LC-03b link failed (Try again / Paste a link); LC-03c moved; LC-03e live now; attendance summary; recording card LC-05 … LC-05f (hide, show, not recorded, try again, upload by hand into a week and attach) | 03 · D4 LC-03 50:1799, LC-03b-e, LC-04 52:1004, LC-05c-f 236:* | Adapted: Move and Cancel are two buttons (not one "Move or cancel" menu) |
| `/staff/live-classes/{classId}/attendance` (`?status=&q=`) | LC-06 attendance: chips, live search, Export CSV, Ask Meet again; LC-06b names to check (suggestions, then everyone in the class; Not a student), LC-06e matched; LC-06c/d change with a reason; participant CSV upload (Teams, Zoom, Meet, a plain sheet) | 03 · D4 LC-06 52:1513, LC-06b 52:1747, LC-06c 233:38683 | Adapted: no "Partly" status (the API has present / absent with minutes) |
| `/staff/students/profile-requests` | ODeL office review of corrections and photos: counts, chips, live search, detail with proof or photos side by side, approve, decline with a note | — (A-03 pattern) | Built (no frame drawn) |
| `/staff/students?student=` | W-22b gains Contact details from the student and Changes | 03 · W-22b | Built |
| `/staff/sign-in` | W-01 Google sign-in | 03 · 2:355 | Built |
| `/staff/sign-in?error=not_linked\|wrong_domain\|no_role` | W-02 Account not linked (+ variants) | 03 · 2:376 | Adapted: no "Email the ODeL office" button (no office email in the contract) |
| `/staff/sign-in?error=suspended\|university_suspended\|cancelled\|expired\|too_many_attempts` | W-01 with a banner per error | 03 · 2:355 | Built (copy written for B0) |
| `/staff/sign-in?reason=idle` | S-02 Signed out | 03 · 60:2493 | Built |
| `/staff/sign-in?signedOut=1` | After S-04 | 03 · 60:2493 | Built (success banner) |
| `/staff/sign-in/two-step` | W-03 2FA code, trust this computer, backup code | 03 · 2:410 | Built |
| `/staff/sign-in/set-up` | W-04 2FA setup → W-05 backup codes | 03 · 2:452, 2:548 | Built |
| `/staff/sign-in/role` | W-06 Choose role | 03 · 2:592 | Built |
| `/auth/continue` | Routes by session stage | — | Built |
| `/staff` | Staff home | — | ODeL admin → `/staff/setup`; other roles: placeholder dashboard |
| `/staff/setup` | W-10 Setup checklist from real data: status, summary, percent, locked reason, Start/Continue/Edit/Review | 03 · 3:304 | Built |
| `/staff/academic-setup` | → Sessions tab | — | Redirect |
| `/staff/academic-setup/sessions` | W-11 sessions list; sheet W-11c new / W-11b edit (Save draft, Save and make active); make active; delete a draft | 03 · 3:644, 348:23327, 197:5010 | Built (late-registration close and a second-semester window added: both in the contract) |
| `/staff/academic-setup/structure?sel=faculty:…\|department:…\|programme:…` | W-12 tree + right panel (programme, department W-12e, faculty), add/edit faculty, department, programme (W-12d … W-12j), W-12c CSV import with row report | 03 · 4:710, 101:2430, 177:3551, 177:3841, 178:3855, 178:4127, 348:23391, 348:23536, 348:23681, 101:2805 | Built |
| `/staff/academic-setup/staffing`, `?tab=centres` | W-16 courses / centres, W-16b who teaches (lecturer, one facilitator per centre, exam officer, email them), W-16c coordinator, W-16d copy from last session (copied + skipped list), W-16e before import banner | 03 · 5:1777, 200:5673, 184:4243, 200:5881, 321:7961 | Built |
| `/staff/academic-setup/grading`, `?programmeId=` | W-17 rules, W-17b edit bands, W-17c weights/bands checked while typing (Save disabled, the API refuses too), W-17d a programme's own rules / use the default again, W-17e standing and degree class | 03 · 5:1976, 206:6425, 206:6948, 205:6041, 205:6313 | Built |
| `/staff/courses` | W-13 catalogue with search, programme, level, semester, lecturer filters and pages; W-13b add / W-13e edit (W-13d choose programmes, core or elective); W-13c CSV import; Export (rows on screen) | 03 · 4:1015, 101:3151, 191:5045, 348:23826, 101:3518 | Adapted: "Content" column and "Short description" left out (B3; not in the contract) |
| `/staff/centres`, `?centre=…` | W-14 centres with status, W-14b centre profile sheet (address, coordinator, phone, rooms), W-14c add centre, W-14d add/edit/remove room | 03 · 4:1332, 197:5256, 197:5533, 197:5768 | Built |
| `/staff/people`, `?person=…` | W-15 people & roles (search, role, status), W-15b invite with scoped roles, W-15c bulk invite CSV, person sheet: edit roles, resend invitation, reset two-step, W-21 suspend (warnings from the suspend check, reason) / restore | 03 · 5:1246, 191:4477, 191:4776, 5:1554 | Built |
| `/staff/reports` | Reports index (audit log; others later) | — | Built |
| `/staff/reports/audit` | University audit log: type and date filters, pages, export of the page | console SA-09 148:993 style | Built |
| `/staff/students`, `?student=…` | W-22 list (search, programme, level, centre, status), W-22b record sheet (edit, resend welcome, send reset code, suspend / restore, consent, history), W-22c add a student | 03 · 210:7084, 210:7325, 210:7587 | Adapted: W-22c has first name + surname (API takes them separately); the centre is a select (the API allows it until B2's move flow) |
| `/staff/students/import`, `?importId=…` | W-18 upload (drag and drop), W-19 row report (ready / errors / warnings, problems with "Show all", problem rows CSV, upload a fixed file), confirm, done; W-18b history sheet | 03 · 6:1864, 6:2061, 101:3847 | Built (CSV only; an Excel file gets "save as CSV UTF-8") |
| `/staff/students/welcome` | W-20 preview, W-20d wording editor (insert a field, live preview, test send of unsaved text, default wording), test send, send with progress (polls every 2 s), W-20c delivery report and failed list | 03 · 6:2318, 216:7631, 216:7808 | Adapted: the button counts students with an email ("Send to N"), the rest are listed as skipped |
| `/staff/*` (Payments, Registration, Help, Settings) | "… is coming in a later phase" | — | Placeholder |
| Staff shell | Side menu + top bar, drawer below 1024 px | 03 · W-10 3:304 | Built |
| Role switcher (side menu) | S-03 Role switcher open | 03 · 3:918 | Built |
| Idle dialog (any staff page) | S-01 Are you still there? | 03 · 3:1043 | Built |
| Sign out (side menu) | S-04 Sign out | 03 · 60:2374 | Built |
| Notification bell | Unread dot + list | Web Top Bar | Built (count loads once per page) |
| `/offline` | Offline page (served by the service worker) | D0 Page State · Offline | Built |
| `/dev/states` | Student shell + Empty, Loading, Error, No access, Signed out, Fee blocked, Offline, Poor connection, Maintenance | D0 16:597, 16:11, 16:128 | Built (dev/mock only) |
| `/dev/mock-google` | Mock Google account picker | — | Mock mode only |

## Console host (`console.localhost:3000`)

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/sign-in` | Console sign-in: email and password (since 28 Nov 2026; no Google), wrong-password count, 15-minute pause | — (owner's wording) | Built |
| `/sign-in/password` (`?first=1`, `?invited=1`, `?email=`) | Set your password / Forgot password: email → emailed 6-digit code → new password → two-step | — | Built |
| `/sign-in/two-step`, `/sign-in/set-up`, `/sign-in/role` | W-03, W-04/W-05, W-06 with platform branding | 03 · as above | Built |
| `/settings` | Your password: change it (signs every other browser out) | — | Built |
| `/` | SA-01 Universities | 03 · 143:375 | Adapted: "Health (7 days)" column replaced by "First admin" (no health data in B0) |
| `/` (no universities) | SA-01 empty state | — (designed in the same style) | Built |
| `/universities/new` step 1 | SA-02 Details, SA-02c empty, SA-02b web address taken | 03 · 143:728, 357:30705, 143:1015 | Adapted: fields follow the contract (see below) |
| `/universities/new` step 2 | SA-03 Branding + live preview, SA-03b contrast failure | 03 · 143:1306, 143:1592 | Built (motto field dropped: not in the contract) |
| `/universities/new` step 3 | SA-04 Rules and payments: fee, centre share, settlement account (bank → verify → confirm the name; saved right after the university is created) | SA-04 | Built |
| `/universities/new` step 4 | SA-05 Review and create | 03 · 146:498 | Built |
| `/universities/{id}?created=1` | SA-05b University created | 03 · 146:657 | Built |
| `/universities/{id}` | SA-01b University page (details, branding, first admin, resend invitation) | 03 · 247:11785 | Adapted: no Edit / Change admin (no endpoints in B0) |
| `/universities/{id}` Payments card | SA-01b fee and split, settlement account (masked), change fee, set or change account | — | Built |
| `/settlement` | Settlement report: totals, per university, per payment (provider / centre / Paystack / student charge / net), Export | — | Built |
| `/staff/sign-in` (console host) | Redirects to `/sign-in`; `next` is always a public path | — | Built |
| `/audit` | SA-09 Audit trail (filter by university, pages, export CSV of the page) | 03 · 148:993 | Built |
| `/health`, `/features`, `/support`, `/releases`, `/help`, `/settings` | "… is coming in a later phase" | — | Placeholder |

SA-02 fields: the design has Full name, Email sender name, Web address, First admin's name and email, Expected students, Plan. The contract's `POST /platform/tenants` needs name, shortName, slug, webAddress, googleDomain and firstAdmin, so the form has Full name, Short name, Web address, Short address (slug), Staff Google domain and the first admin; sender name, expected students and plan wait for the API.

## Responsive

- Staff and console screens were designed for desktop. Below 1024 px the side menu becomes a drawer (menu button in the top bar); below 768 px tables become stacked cards, two-column forms become one column, and button rows stack full width. Every button and link is at least 48 px tall below 768 px.
- Sign-in screens drop the brand panel below 1024 px; the crest and name sit in a brand-coloured bar above the form.
- Student shell: top app bar + bottom tab bar on phones and tablets (01 Student Mobile), side menu + top bar from 1024 px (02 Student Web).

## B5 Exams and CBT (university host)

Figma: page **D5 Exams and CBT** in 03 Staff Web, 02 Student Web, 01 Student Mobile. Contracts: odel-backend `docs/api-b5-exam.md`, `docs/api-b5-cbt.md`.

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/staff/question-banks` | XO-01 banks by course (counts by difficulty, review, status), XO-01b create a bank; the lecturer's own courses (XO-02d) | 03 · D5 XO-01 | Built |
| `/staff/question-banks/{bankId}` (`?status=&topicId=&type=&difficulty=&q=&open=`) | XO-02 questions with status chips, filters, live search, pages; XO-02b settings; XO-02c lock / unlock with a reason; approve all; XO-03 / XO-03b / XO-03d editor (four types, marking guide that must add up); XO-03c review panel (approve, return with a comment, next awaiting review) | 03 · D5 XO-02, XO-02b, XO-02c, XO-03, XO-03b | Adapted: the editor is a side sheet; no per-question tags or "81% got it right" stats (not in the API) |
| `/staff/question-banks/{bankId}/import` | XO-04 template, check, row report; XO-04c fix a row (re-checked), skip, add | 03 · D5 XO-04, XO-04c | Adapted: CSV or .xlsx only (no Word file: the API takes CSV/XLSX) |
| `/staff/exams` | XO-05c exams this semester (the lecturer's LX-05 My exams), XO-05d set an exam (course, CBT or paper) | 03 · D5 XO-05c, LX-05 | Adapted: no "Online from home" mode (B10) |
| `/staff/exams/{examId}` | XO-05 draw rules topic × difficulty (× type) with the bank's counts and the live too-few check (XO-05b), autosave; Section B answer n of m; paper exams: question paper PDF, print time, marks, scores due (XO-05e … XO-05h); publish / unpublish / delete draft | 03 · D5 XO-05, XO-05b | Built |
| `/staff/exams/{examId}/preview?a=&b=` | XO-06 two sample papers side by side, correct options, bank letters, "Draw another" | 03 · D5 XO-06 | Built |
| `/staff/exam-timetable` (`?tab=absentees`) | XO-07 sittings; XO-08 schedule sheet with the live plan (seats per centre, XO-08c second sitting, XO-08b special sitting for clashes, centres that do not run CBT); XO-09c absentees with make-up booking | 03 · D5 Q XO-07 … XO-08c | Adapted: a list of sittings instead of a calendar grid |
| `/staff/exam-timetable/{slotId}` | One sitting: centres, seats given, publish, move and cancel with a message (B24), each room's console | 03 · D5 Q | Built |
| `/staff/exam-seats` | CO-01 the coordinator's sittings (needs seats, seats given, on now, ended) | 03 · D5 R CO-01 | Built |
| `/staff/exam-seats/{slotId}/{centreId}` | CO-02 allocate by matric order, CO-02b waiting for a seat, not eligible, confirm and send slips; CO-02c seat list and seat changes; out-of-order seats; invigilators (B9); CO-03 attendance sheet PDF | 03 · D5 R CO-02 … CO-03 | Built |
| `/staff/exam-day` | XO-10 exam day at all centres (exam officer, admin, director; refreshes every 30 s); coordinators and invigilators: their rooms today | 03 · D5 XO-10 | Built |
| `/staff/exam-day/{sittingId}` | CO-04 … CO-06b console: seats live every 5 s with filters by tile, start / end with confirms, pause / resume, extra time (room, one candidate E-31), move a candidate (E-30), end one exam, mark absent, incidents, hall link, session report (PDF, CSV); XO-10b read-only for the exam officer | 03 · D5 T CO-04 … CO-06b | Built |
| `/staff/marking` | XO-09 marking progress with Remind the lecturer | 03 · D5 XO-09 | Built |
| `/staff/marking/{examId}` | LX-01 scripts to mark per theory question, Submit scores (complete marking), results (CSV) | 03 · D5 LX-01 | Built |
| `/staff/marking/{examId}/questions/{questionId}` (`?script=`) | LX-02 anonymous theory marking: answer, guide points, total, private comment, save and next script | 03 · D5 LX-02 | Built |
| `/staff/marking/{examId}/scores` | LX-03 … LX-04e paper scores: download the sheet, upload, rows with errors (fix, skip), registered but missing (absent, incomplete, a score), typed scores, add | 03 · D5 LX-03 … LX-04c | Built |
| `/exams` | X-01 exam timetable (seat, room, slip code, submitted with receipt, missed with make-up), X-03 slip PDF, E-22 not eligible | 02 · D5 S X-01, X-03, E-22 | Built |
| `/exam-hall?room=<key>&seat=` | X-10 … X-16b, E-25 … E-31: the exam hall (no session) at 1366×768: sign-in by matric and slip code (wrong details, wrong centre, room or time, closed, not eligible), paper downloaded first, waiting for the start, navigator and flags, keyboard, server clock, five minutes left, pause overlay, offline banner while answers keep saving (IndexedDB outbox with sequence numbers), reload / power cut resume (also offline, on the same computer), time up online or offline, submit confirm and receipt, submitted while offline; the service worker keeps the page | 02 · D5 T2 X-10 … X-16b | Adapted: none left for resuming (sign-in returns her stored answers and flags, so another computer carries on where she was) |
| `/staff/centres?centre=` | B5: the centre profile's **Runs CBT** switch | — | Built |
| `/staff/people` | B5: the **Invigilator** role (scope: a study centre) | — | Built |

## B6 Results (university host)

Figma: page **D6 Results** in 03 Staff Web and 02 Student Web. Contract: odel-backend `docs/api-b6-results.md`. The menu item **Results**
is on the lecturer's, HOD's, dean's, director's, Registry's, ODeL admin's and management's menus; tabs under each page show that role's
Results pages.

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/staff/results` (`?q=&status=&page=`) | Lecturer: RS-01 My result sheets (live search, status filter, 25 a page). HOD / dean / director: RS-08 / RS-12a / RS-13a the inbox at their step, a group per department (faculty for the director) with its summary line, approve the group with a confirm (RS-09e), return some sheets with a comment, change requests waiting. Registry and ODeL admin start on Senate; management on Result sheets | 03 · D6 V RS-01, W RS-08, RS-12a, RS-13a | Built |
| `/staff/results/sheets` | Every sheet in my scope with where it is | 03 · D6 RS-01 | Built |
| `/staff/results/sheets/{sheetId}` | RS-02 score sheet: exam from B5 read-only (lock icon), coursework typed (saves on leave / Enter) or uploaded (template, check, row report, confirm), live totals and grades, search, missing only, 25 a page; RS-02b missing scores; RS-02c enter the score, Absent (0) or Incomplete (I); RS-03 preview and RS-04 submit with a confirm, then locked (RS-05); RS-06 … RS-06c returned: comment, fix (Changed), answer, resubmit; timeline with comments and answers; RS-07 request a change on a row (coursework or exam, reason, evidence, optional file); RS-08b approve or return at my step | 03 · D6 V, W RS-02 … RS-08b | Built |
| `/staff/results/changes` (`?status=`) | RS-07b my change requests; RS-11 HOD approves, RS-11b director signs off (applied at once, GPA/CGPA before and after), RS-11c / RS-11d declined with a reason | 03 · D6 X RS-07b, RS-11 … RS-11d | Built |
| `/staff/results/broadsheet` (`?departmentId=&level=&q=&page=`) | RS-09 department broadsheet (courses, totals and grades, units, GPA, CGPA provisional, flags), approve / return the department at my step, export CSV; RS-09c final level with "Eligible to graduate n of m" and the graduation list; RS-09d read-only for the dean | 03 · D6 W RS-09, RS-09c, RS-09d | Built |
| `/staff/results/summary` (`?facultyId=`) | RS-12 departments of the dean's faculty, RS-13 faculties for the director (sheets, past my step, students, pass rate, probation, least advanced status); approve or return a row | 03 · D6 W RS-12, RS-13 | Built |
| `/staff/results/senate` | RS-17a waiting for Senate (per faculty), RS-17 approved (all or some sheets) with the minute reference and meeting date, RS-17b not approved with what Senate asked for (back to the lecturers), decisions recorded, RS-17c changes for Senate to note | 03 · D6 Y RS-17 … RS-17c | Built |
| `/staff/results/publish` | RS-15 released vs held counts, what is still in approval, publish now (RS-15e confirm) or at a set time (RS-15c), scheduled with cancel (RS-15d), publications so far; RS-15b held results with release; RS-15g / RS-15h hold a student (university's request or conduct case, never fees) | 03 · D6 Y RS-15 … RS-15h | Adapted: holds are per student and semester (the API has no single-course hold) |
| `/staff/results/sync` · `/staff/results/sync/{batchId}` (`?status=&page=`) | RS-16 batches (publication, change, release) with accepted / rejected / held back; RS-16b records with reasons, sync again ("Nothing to send …"), portal file (CSV); RS-16c / RS-16d record detail: what was sent, attempts, the fix, retry | 03 · D6 Y RS-16 … RS-16d | Built |
| `/staff/results/audit` (`?courseId=&actorId=&action=&from=&to=&page=`) | RS-14 audit trail with filters and old → new values | 03 · D6 RS-14 | Built |
| `/staff/results/settings` | The approval order (ODeL admin edits; others read) | — | Built |
| `/results` | G-01 not out yet (timeline, CGPA so far); G-01b / G-01c held; G-02 the semester (GPA, CGPA, units, standing, carry-overs, courses, statement PDF and code); E-33 probation and E-34 corrected notices; tabs This semester · CGPA history · Progress | 02 · D6 Z G-01 … G-02d, E-33, E-34 | Built |
| `/results/semesters/{semesterId}` | G-02 / G-02c one semester, E-34b why a result was changed | 02 · D6 Z G-02, E-34b | Built |
| `/results/history` | G-03 CGPA history (earlier semesters from the university's records; platform semesters open) | 02 · D6 Z G-03 | Built |
| `/results/progress` | G-04 units passed, carry-overs; G-04b requirements met (or what is outstanding) | 02 · D6 Z G-04, G-04b | Built |
| `/verify-results?code=` | Public statement check (no sign-in): genuine, replaced by an amended one, or not found | — | Built |
| `/` (student Home) | Results card: out (GPA, CGPA), held, corrected, probation | 02 · D6 E-32 | Built |

## B7 Centres and dashboards (university host)

Figma: page **D7 Centres and dashboards** in 03 Staff Web; the student check-in frames in 02 Student Web. Contracts: odel-backend
`docs/api-b7-centres.md` (centre-service, the cbt-service computer endpoints) and `docs/api-b7-reporting.md` (reporting-service).
The coordinator's menu starts with her centre's pages; the director's and management's with the dashboards; the ODeL admin has
**Dashboards** and, on **Centres**, the change requests. `?centre=` chooses the centre for a coordinator of several centres (the
centre switcher in the header); another centre is refused plainly (`not_your_centre`).

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/staff/centre` | CD-01 centre dashboard: Students, Fee paid, Registered, Active this week (each opens CD-02 with its filter; "n not paid" / "n not registered" too), the inactive students with Message these n, today and this week's sessions, computers out of service, live classes this week, "Updated n min ago"; CD-01b a new session (checklist: students imported, registration window, rooms and computers) | 03 · D7 CD-01, CD-01b | Built |
| `/staff/centre/students` (`?q=&programmeId=&level=&registration=&fee=&activity=&sort=&page=`) | CD-02 students: live search, chips (All, Inactive 14+ days, Not paid, Not registered), Programme / Level / Registration / Fee / Activity / Sort filters, attendance %, 25 a page; CD-02c tick rows → "3 selected · Message 3 students · Export · Clear", nothing ticked → Message these n; CD-02b Excel or PDF ("Export ready · akure-students.xlsx") | 03 · D7 CD-02, CD-02b, CD-02c | Built |
| `/staff/centre/students/{studentId}` | CD-03 record: registration and courses, fee (paid or not), last active, attendance, tutorials with marks; CD-03b notes; CD-08b message her | 03 · D7 CD-03, CD-03b, CD-08b | Built |
| `/staff/centre/computers` | CD-04 rooms and computers with each room's seats (out of service greyed); CD-04b mark out of service with the capacity change (30 → 28) and an optional back-by date; CD-04d back in service from Mark fixed or a grey seat (CD-04h); CD-04g record a check (all working, or faulty seats) | 03 · D7 CD-04 … CD-04h | Adapted: no room editing here (the ODeL office edits rooms on Centres); CD-04e's over-capacity chip is on the exam seats page (B5) |
| `/staff/centre/sessions` (`?when=PAST|ALL&page=`) | CD-05 in-person sessions (Upcoming / Earlier / All); CD-05b add (tutorial or paper-exam sitting, course, room, date, times, facilitator, late minute, tell the students); CD-05c edit or cancel with a reason (students told by email and in-app) | 03 · D7 CD-05 … CD-05f | Built |
| `/staff/centre/sessions/{sessionId}` | CD-06 the register: Present / Late / Absent / Not marked with live counts, kept on the device as you go; CD-06b offline (marks kept, sent as one batch with its id when back: "Back online · attendance sent"); CD-06d "n students are not marked" (Mark them absent / Leave them / Go back); CD-06e paper exam (Present / Absent, script collected); CD-05d once saved or past: who marked it and how, Correct with a reason, corrections, students refused at check-in, export | 03 · D7 CD-06 … CD-06e, CD-05d | Built |
| `/staff/centre/sessions/{sessionId}/check-in` | CD-06c / CD-06f the check-in QR: changes every 20 s (countdown), the 6-character code under it, n of m checked in, recent check-ins, students not on the list, full screen for a projector; CD-06g close → counts and the register | 03 · D7 CD-06c, CD-06f, CD-06g | Built |
| `/staff/centre/profile` | CD-07 profile (address, coordinator, phone, opening hours, power backup, rooms, computers, last check); CD-07b request a change (opening hours, phone, power backup); CD-07c requested / approved / declined with Withdraw | 03 · D7 CD-07 … CD-07c | Built |
| `/staff/centre/messages` · `/staff/centre/messages/{messageId}` | CD-08 messages sent from the centre; delivery per recipient (email status, bell) | 03 · D7 CD-08 | Built |
| `/staff/centre/reports` | CD-09 students list, attendance, fee status (paid or not), engagement: preview, Excel, PDF | 03 · D7 CD-09 | Built |
| `/staff/centre/payments` (`?q=&status=&page=`) | Payments at my centre (D2 B26), read only: paid / not paid / confirming, the amount the student paid, never the split | — | Built |
| `/staff/centres/change-requests` | ODeL admin (backlog D7 B17): waiting requests with Approve or Decline (reason); the decided ones; "Change requests n" banner on `/staff/centres` | — | Built |
| `/staff/dashboard` | DR-01 programme health (Students, Fee paid, Weekly active, Results waiting; active by centre, lowest 6; trend; course readiness rows → DR-03; results in the approval chain with "Waiting for you"; pass rate by centre, lowest 3 → DR-06b; Programmes and Reports buttons; Refresh now for the director and admin, "Updated n min ago" for all); DR-01b week 1 of a new session; MG-01 for management (Students, Study centres, Weekly active against the target, Pass rate; students by faculty; quality indicators; Download overview PDF) | 03 · D7 DR-01, DR-01b, MG-01 | Built |
| `/staff/dashboard/centres` (`?sort=&status=NEEDS_ATTENTION&q=&page=`) | DR-06 all centres (coordinator, students, fee paid %, weekly active, inactive, computers, pass rate, status), DR-06b by pass rate, MG-03 (read only), Export | 03 · D7 DR-06, DR-06b, MG-03 | Built |
| `/staff/dashboard/centres/{centreId}` (`?tab=courses|students`) | DR-02 centre in detail against all centres (two-line chart); DR-02b courses at the centre; DR-02c students (read only, least active first); DR-05b Message the coordinator | 03 · D7 DR-02 … DR-02c, DR-05b | Adapted: Help requests tab arrives with D9 |
| `/staff/dashboard/courses` (`?filter=&q=&page=`) | DR-03 course readiness with chips (content this week, no content for 2 weeks, live class this week or not, results pending, no lecturer); Message lecturer (DR-05, copy the HOD) or Message HOD (DR-05c) per row; Export | 03 · D7 DR-03, DR-05, DR-05c | Adapted: "results overdue" is "results pending" (no due date in the API) |
| `/staff/dashboard/courses/{courseId}` | DR-03b course in detail: lecturer, HOD, content by week, live classes held, activity by centre, pass rate, Message lecturer / HOD | 03 · D7 DR-03b | Built |
| `/staff/dashboard/programmes` | DR-08 / MG-04 programmes: students, fee paid, weekly active, pass rate | 03 · D7 DR-08, MG-04 | Built |
| `/staff/dashboard/reports` | DR-04 / MG-02 reports: enrolment, attendance, fee status, results, engagement (group by centre, programme, level or course), students, centres, course readiness; Show report (preview), Excel, PDF | 03 · D7 DR-04, MG-02 | Built |
| `/staff/dashboard/results` | MG-05 pass rates by faculty and programme, publication | 03 · D7 MG-05 | Built |
| `/staff/dashboard/students` (`?centreId=&fee=&registered=&active=&inactive=&…`) | The list a "students" number opens on the dashboards (read only) | — | Built |
| `/check-in` (`?t=`) | CI-01 today's and the week's in-person sessions; CI-02 scan in the page with the phone's camera (or the phone's own camera opens `/check-in?t=…`); CI-02e no camera → type the 6-character code; CI-03 checked in (present or late), already checked in; CI-02b code changed; CI-02c not on the list; CI-02d closed; CI-04 signed out → sign in, then back here | 02 · D7 CI-01 … CI-04 | Built (web only, owner decision) |
| `/` (student Home) | Check-in is open card (or "Checked in · 10:04") | 02 · D7 CI-01 | Built |

Owner decisions over the design: email and the in-app bell only (the design's "In-app and SMS" reads "Sent by email and in the portal's
bell"); web only; management has no write buttons anywhere; fees are paid / not paid only.

## B11 Close the semester, start the next (university host)

No Figma: designed in the ODeL look (the W-11 and B6 components). Contract: odel-backend `docs/api-b11-semester-close.md`. The director
and management have **Sessions & semesters** in the menu (management: these pages only, read-only, no buttons); the ODeL admin reaches it
under Academic setup.

| Route | Screen | Status |
|---|---|---|
| `/staff/academic-setup/sessions` | W-11 plus each semester's chip (Open / Closed / Archived; Not started in a draft) and "Closed … by …"; the active session's three steps (Close semester · Open 2nd semester / Change dates / Close semester · Start the next session or Continue with the draft); "Review or undo the promotion" while it can be undone; archived sessions have no Edit | Built |
| `/staff/academic-setup/sessions/semesters/{semesterId}/close` (`?done=1`) | Close page: Must be done / Worth a look / Done cards, the checklist (blocking first, counts, lists, Fix this / Open), Check again, What closing will do (preview), Close with the confirm naming the semester; closed (what the close did, next step) and already closed | Built |
| `/staff/academic-setup/sessions/semesters/{semesterId}/open` (`?done=1`) | Open the 2nd semester: dates, registration window, the fee read-only, confirm; cannot open (with the reason) | Built |
| `/staff/academic-setup/sessions/next` (`?step=dates|copy|promotion|confirm|done&sessionId=&q=&page=`) | Next-session wizard: 1 dates (fee read-only), 2 copy review (Fix → Staffing with `?sessionId=`), 3 promotion preview (by programme and level; exceptions paged, live search), 4 confirm; done: undo until … with a countdown, undone, expired; cannot start while the 2nd semester is open | Built |
| `/staff/academic-setup/staffing?sessionId=` | Staffing for the next (draft) session, from Fix | Built |
| every staff page | Read-only notice for coordinators, lecturers and other staff (`/academic/close-notice`), dismissible per closed semester | Built |
| `/` (student Home) | "Semester closed" card (GPA, CGPA, standing, carry-overs, next registration date and fee); the graduate's Congratulations with the statement and progress | Built |
| `/registration` | `semester_closed`, `graduated`, `earlier_fee_not_paid` (Pay the earlier fee → Payments) | Built |
| `/courses` (`?semesterId=`) | Semester picker; a closed semester's courses with an Archived badge and banner, no actions | Built |

API gaps (the web works around them): checklist links and the copy review's `editPath` use `/staff/academic/…`, `/staff/registration/approvals`
and `/staff/live`, which the web maps to its routes; the promotion exceptions have no search parameter (a search reads every page,
100 at a time); the student's semesters for the archive picker come from `GET /registration/me/registrations`, and nothing says
which of them are closed (an earlier semester is shown as archived); the copy review's needs-attention rows do not open the course or
centre directly on Staffing; after an undo, `GET …/promotion` answers `applied: null` (the undone promotion, who undid it and when are not
reported), so the web says "The promotion was undone" from the address.

## B10 Full operations

Contract: `docs/api-b10-operations.md` (odel-backend). Figma: pages **D10 …** in 03 Staff Web and 02 Student Web.

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/exams` (student) | Online exams (from home) cards above the timetable | 02 · D10 PX | Built |
| `/exams/online/{examId}` | PX-01 check, PX-01b camera refused, PX-02 consent, WAIT, PX-04 the exam (camera, a photo every N s, autosave, warnings, timer), PX-04c/d submit, PX-05 back, PX-06 submitted, PX-07 result; a second device refused | 02 · D10 112:374 … 173:1201 | Adapted: no ID/face check (PX-03), no centre-seat request (PX-02b/c), no appeal (PX-08); the exam covers the page instead of a separate layout |
| `/results/transcripts` | TR-00 my transcripts, TR-01 / TR-01b request | 02 · D10 173:1172, 113:1046 | Adapted: no payment step (the fee is shown; the Registry confirms payment) |
| `/results/transcripts/{id}` | TR-02 status (on hold, not issued), TR-03 signed with code and download | 02 · D10 113:1406, 113:1743 | Built |
| `/verify-results` | TR-04 the public check: TRANSCRIPT or STATEMENT OF RESULT | 02 · D10 | Built |
| `/staff/exams/{examId}/online` | PR-03 online exam rules | 03 · D10 242:10552 | Adapted: the rules the API has (window, photos, gap, size, warnings, tab switches, keep days); no centre-seat cut-off or ID check |
| `/staff/proctoring` | PR-01 review queue with exam picker, chips (To review, Flagged, Reviewed, Panel cases = PR-04) | 03 · D10 135:392, 244:12041 | Built |
| `/staff/proctoring/{sittingId}` | PR-02 sitting (flags, check, timeline, photos), PR-02d photo viewer, PR-02b decide, PR-04b panel outcome | 03 · D10 135:819, 290:6814, 135:1149, 244:12205 | Adapted: clear or refer only (no re-sit, PR-02c); no Previous/Next sitting |
| `/staff/results/sheets/{id}` | the exam column shows *Held* for a sitting under review | 03 · D6 RS-02 | Built |
| `/staff/transcripts` | RX-01 Registry list (chips with counts, live search, paged) | 03 · D10 135:1353 | Built |
| `/staff/transcripts/{id}` | RX-02 check, RX-02b hold, release, reject, RX-02d signed with code and PDF | 03 · D10 135:1709, 135:1965 | Adapted: no "Mark dispatched" (no waybill) and no RX-04 settings |
| `/staff/results/broadsheet` | RS-09d broadsheet per programme; Excel and PDF | 03 · D6 | Built |
| `/staff/dashboard/reports` | RP-01/RP-02 … RP-02e reports (assessment completion added; results by centre and programme), RP-04 NUC pack, RP-06 past packs | 03 · D10 137:1705, 246:12199, 139:738 | Adapted: no scheduled reports (RP-05) or Support report (RP-02f) |
| `/staff/centre/timetable` | CT-01 room timetable (week), CT-01b out of use, CT-02 book (once or weekly), move, cancel (series), CT-02b clash with free rooms | 03 · D10 CT-01 … 141:1003 | Adapted: no exam-week locked view (CT-01c); free rooms only (no "Room 2 from 12:00") |
| `/staff/issues` | CT-03 a centre's issues (coordinator), CT-05 every centre (office, director, exam officer), CT-04 log | 03 · D10 141:1729, 247:10776 | Adapted: one page for both, with a centre filter; menu item "Centre issues" for every role that sees issues |
| `/staff/issues/{id}` | CT-03b issue with history, CT-03c / CT-05b add an update | 03 · D10 286:6747, 247:10996 | Adapted: no "switch the mock CBT to offline mode" |

## B10 Provider console (console host)

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/` | SA-01 universities: live search, status chips with counts, paged | 03 · D10 143:375 | Adapted: no suspend (SA-01c) |
| `/features` | SA-07 feature switches per university, SA-07b reason dialog | 03 · D10 147:1371, 286:6351 | Adapted: no impact count when switching off |
| `/health` | SA-06 platform health (uptime 24 h / 30 days, video, payments, email; no SMS) | 03 · D10 147:1031 | Adapted: no incidents (SA-06b … e) |
| `/support` | SA-08 find an account, SA-08b start with reason and ticket, past views | 03 · D10 148:381, 148:635 | Built |
| `/support/{id}` | SA-08c read-only view with banner and timer, End view; SA-08d ended | 03 · D10 148:791 | Built |
| `/audit?tenantId=` | SA-09 now carries support-view and feature-switch entries | 03 · D10 148:993 | Built (no new filters) |
## B9 Support and community (university host and console)

Contract: `docs/api-b9-support.md` (support-service, with notification preferences and templates in notification-service). The `can`
flags on a ticket decide its buttons; toasts are the API's `message`. The links in emails and the bell land on these routes.

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/help` · `/staff/help` | H-01 / SH-01 help centre: search as you type (300 ms; `record=true` once on Enter or leaving the box), articles, My tickets (open ones, See all tickets, Raise a ticket); E-49 no answer → Raise a ticket with the words as the subject | 02 · D9 H-01, H-02, E-49; 03 · SH-01 | Built |
| `/help/articles/{id}` · `/staff/help/articles/{id}` | H-03 article, Was this helpful (Yes / No, changes the vote), Still stuck → Raise a ticket | 02 · D9 H-03 | Adapted: one text body (the editor has no step list) |
| `/help/tickets/new` (`?subject=`) · `/staff/help/tickets/new` | H-04 / SH-02 raise a ticket: category, course (optional, registered courses), subject, details, up to 3 files (PDF/JPG/PNG, 5 MB); H-05 / E-50 ticket sent (who, clock) | 02 · D9 H-04, H-05, E-50; 03 · SH-02 | Built |
| `/help/tickets` · `/staff/help/tickets` | H-06 my tickets: Open and Closed groups | 02 · D9 H-06 | Built (two groups, no chips, as fixed) |
| `/help/tickets/{id}` · `/staff/help/tickets/{id}` | H-07 conversation (status, clock, who has it, history), E-51 we need your answer, H-08 is it fixed (Yes / Still not working), H-08b rating, E-52 reopen, H-06b closed, E-53 too late | 02 · D9 H-06b … H-08b, E-51 … E-53, E-57 | Built |
| `/staff/support/tickets` (`?level=&status=&centreId=&category=&q=&mine=&overdue=&page=`) | TQ-01 centre queue (coordinator), TQ-03 ODeL office queue (admin; director and management read): cards, status chips with counts, Past 48 hours and Mine, Level / Centre / About filters, live search, oldest clock first | 03 · D9 TQ-01, TQ-01b, TQ-01d, TQ-03 | Built |
| `/staff/support/tickets/{id}` | TQ-02 / TQ-04: conversation with staff-only notes, Reply / Staff-only note / Ask a question (clock pauses), Move up (TQ-02b, TQ-04b), Send back (TQ-04c), Mark fixed, Assigned to (TQ-04d), Category; TQ-02c moved up · note only | 03 · D9 TQ-02 … TQ-04d | Built |
| console `/support/tickets` · `/support/tickets/{id}` | TQ-05 platform queue (University column), TQ-06 ticket with the whole conversation and clock, TQ-06b mark fixed, TQ-06c send back | 03 · D9 TQ-05 … TQ-07 | Adapted: linked tickets not built; assign offers "Me" only (no console staff list in the API) |
| `/staff/support/articles` (`?tab=no-answer&status=&q=&new=`) · console `/support/articles` | FQ-01 help articles (status, shown to, helpful, Publish / Unpublish / Delete), FQ-02 edit, FQ-02b new (Save draft / Publish), Searches with no answer → Write an article; the console's are platform-wide | 03 · D9 FQ-01 … FQ-02b | Built; FQ-03 categories not built (fixed list) |
| `/forum` · `/forum/{forumId}` · `/courses/{offeringId}?tab=forum` | F-01 the forums of her courses and a course forum: pinned first, chips All / Unanswered / Pinned / Mine, live search, Ask a question (F-03) | 02 · D9 F-01, F-03 | Built |
| `/forum/threads/{threadId}` · `/forum/{forumId}/rules` | F-02 thread: replies, Follow, Report (F-04), locked (E-55); F-02b the rules (the pinned locked thread). Staff who open a student link are sent to `/staff/forum/threads/{id}` | 02 · D9 F-02, F-02b, F-04, E-54, E-55 | Built |
| `/staff/forum` · `/staff/forum/{forumId}` · `/staff/forum/threads/{threadId}` | FM-00 forums the lecturer or facilitator moderates (every one for the ODeL office), FM-00b new post with Pin / Lock, FM-03 thread: reply as moderator, Pin, Lock, Hide, Restore, Warn | 03 · D9 FM-00, FM-00b, FM-03 | Built |
| `/staff/forum/{forumId}/reports` (`?status=DONE`) | FM-01 reported posts (Waiting / Dealt with), FM-02 Hide with a reason, Dismiss, Warn | 03 · D9 FM-01, FM-02 | Built |
| `/staff/forum/conduct` | FM-04 forum conduct (hides and warnings, 30 days, times this month) | 03 · D9 FM-04 | Built |
| `/staff/groups` · `/staff/groups/{courseId}/{centreId}` (`?activity=INACTIVE&q=`) | FG-01 my groups, FG-01b all students, FG-02 inactive, FG-02b nobody inactive; FG-03 Message the n inactive / the group / n selected | 03 · D9 FG-01 … FG-03 | Built |
| `/staff/groups/messages` · `/staff/groups/messages/{id}` | FG-04 sent messages, FG-03b delivery per student | 03 · D9 FG-03b, FG-04 | Built (no reply thread: H-11 not in B9) |
| `/staff/templates` · `/staff/templates/{key}` | NT-01 templates (live search, area), NT-02 Email and Bell tabs, placeholders, Preview with sample data, Save (unknown placeholder refused), Reset to default | 03 · D9 NT-01, NT-02 … NT-02e | Adapted: email and bell only |
| `/settings` · `/staff/settings` | N-01 notification settings: bell always on, email switch per kind, payment and security emails locked with the reason | 02 · D9 N-01, N-01b | Adapted: no SMS, WhatsApp or quiet hours (N-02, N-02b, N-03, N-01d not built) |

Owner decisions over the design: email and the bell only; web only; management read only everywhere; lists paginated with live search.
Not in B9: counselling (H-09, H-10, E-56), the facilitator's message thread (H-11), linked tickets.

## B8 Assessments (university host)

| Route | Screen | Figma | Status |
|---|---|---|---|
| `/staff/assessments` | Courses with assessments, to mark and on hold (lecturer, facilitator, HOD, director, admin, management) | 03 · D8 | Adapted: a course list before AB-01 (the design opens AB-01 from My courses) |
| `/staff/assessments/courses/{courseId}` | AB-01 course assessments, AB-01b empty, AB-01d row menu (edit, results or marking, duplicate, close early, delete draft), on-hold and weighting banners | 03 · D8 AB-01 121:460 | Built (no "3 students asked for more time" banner: the course view has no count) |
| `…/courses/{courseId}/bank` | Question bank: search, kind filter, new, edit (AB-03b, AB-03f), remove; AB-03i empty | 03 · D8 AB-03b/f/i | Adapted: no difficulty (the API has none) |
| `…/courses/{courseId}/weights` | AB-06 / AB-06b weighting with the field outlined | 03 · D8 AB-06 121:3608 | Built |
| `…/courses/{courseId}/gradebook` | MK-06 gradebook (search, centre, tags, Excel), MK-07 send, MK-06d after sending | 03 · D8 MK-06 123:4886 | Adapted: a cell opens the quiz results or the submissions (MK-06c's change is the marking screen; the gradebook has no submission id) |
| `…/courses/{courseId}/on-hold` | MK-03b on hold for originality | 03 · D8 MK-03b 248:11594 | Adapted: To review / Held only (no student replies or HOD referral in the API) |
| `/staff/assessments/{id}` | AB-02 / AB-02b quiz settings, AB-03 questions (reorder, edit, remove), AB-03h bank picker, AB-04 / AB-04b publish; AB-05 assignment builder, brief PDF, rubric, AB-05c who marks, AB-05b publish | 03 · D8 AB-02 … AB-05c | Built |
| `/staff/assessments/{id}/results` (`?tab=questions`) | AB-07 by student, AB-07a by question, AB-07b another attempt | 03 · D8 AB-07 245:4279 | Adapted: Export is the page on screen (CSV) |
| `/staff/assessments/{id}/short-answers` | MK-05 short answers, MK-05b finish | 03 · D8 MK-05 123:4545 | Built |
| `/staff/assessments/{id}/groups` | MK-08 marking by centre | 03 · D8 MK-08 246:13272 | Adapted: no "Remind facilitators" (not in the API) |
| `/staff/assessments/{id}/submissions` (`?filter=&centreId=`) | MK-01 submissions with filters, MK-08a one group, MK-01c release preview and confirm | 03 · D8 MK-01 123:1935 | Adapted: no ZIP download, no Queries chip |
| `/staff/assessments/submissions/{id}` | MK-02 / MK-02b marking, MK-08b change a mark (reason after release), MK-03 originality (clear or hold) | 03 · D8 MK-02 123:2777, MK-03 123:3583 | Adapted: the file opens in a new tab (10-minute link); no "Ask for a new file", no pinned comments |
| `/staff/assessments/{id}/extensions` | MK-04 requests, MK-04b decide, give more time | 03 · D8 MK-04 123:3946 | Built |
| `/staff/assessments/marking` | MK-00 marking list, MK-00b nothing to mark | 03 · D8 MK-00 247:11281 | Built |
| `/assessments` | AS-01 list by due date (All / To do / Done), AS-00 nothing yet | 02 · D8 AS-01 101:689 | Built |
| `/assessments/{id}` | AS-02 / AS-02b quiz intro, E-36b closed not attempted; AS-08 brief, AS-09 … AS-13 upload, receipt, version 2, E-40 … E-44 late and closed, AS-14 / AS-15 more time, E-45 / E-46, AS-16 / AS-16c feedback | 02 · D8 | Adapted: no "Ask about this mark" (AS-18 not in the API) |
| `/assessments/{id}/quiz` | AS-03 … AS-06 player (server timer, autosave, resume, Resume here, time up), E-35 … E-39 | 02 · D8 AS-04 101:2190 | Built (full screen, 390×844) |
| `/assessments/attempts/{attemptId}` | AS-07 / AS-07b result, E-39 time up | 02 · D8 AS-07 101:3247 | Built |
| `/assessments/coursework` | AS-17 / AS-17b my coursework | 02 · D8 AS-17 103:4205 | Built |
| `/staff/results/sheets/{id}` (B6) | RS-02 "From assessments", typing refused, change the source to Typed | 03 · D6 | Built |

# QA script · B7 Centres and dashboards (dev)

## Purpose

This script tests **phase B7**. **Mrs Bisi Ade** runs **Akure Study Centre** from one place: her dashboard shows her students, today's
tutorial and how many students have been inactive for 14 days; she messages the inactive students and one student, marks two computers
in a CBT room out of service and puts one back, adds and changes a tutorial, and runs Saturday's **MTH 211 revision tutorial**, where
**Adeola Okafor** (WU/ODL/24/0153) checks in by scanning a QR code on her phone and a student who is not on the list is refused. The
register keeps working without a connection. **Mrs Ngozi Adebayo** (ODeL admin) approves a change to the centre's opening hours.
**Dr Ronke Afolabi** (ODeL director) sees programme health across the centres, finds a course that is not ready and messages its
lecturer. **Prof. Bayo Adebayo** (management) reads the overview, downloads a report and can change nothing. It covers:

- **the centre** (CD-01 … CD-09): dashboard (CD-01) and a new session (CD-01b), students with search, filters, ticking, messages and
  export (CD-02 … CD-02c), the student record and notes (CD-03, CD-03b), rooms and computers (CD-04 … CD-04h), in-person sessions
  (CD-05 … CD-05d), the register with offline marking and "some not marked" (CD-06 … CD-06e), the check-in QR (CD-06c … CD-06g),
  the centre profile and change requests (CD-07 … CD-07c), messages and delivery (CD-08, CD-08b), centre reports (CD-09), payments at
  the centre (read only);
- **the student** (CI-01 … CI-04): check-in on the phone (scan, or type the code without a camera), present or late, already checked
  in, code changed, not on the list, closed, and the Home card;
- **the ODeL office**: change requests (approve, decline), the dashboards, Refresh now;
- **the director** (DR-01 … DR-08): programme health, all centres, a centre in detail (courses, students), course readiness and a
  course in detail, messages to a lecturer, HOD or coordinator, programmes, reports;
- **management** (MG-01 … MG-05): overview, centres, programmes, pass rates, reports, all read only;
- **messages**: email and the in-app bell only (no SMS, no WhatsApp).

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff (the coordinator lands on her centre's **Dashboard**, the director and
  management on theirs)
- Students: https://wesley.odel-dev.oyeksglobal.com/check-in (Adeola Okafor, on a phone)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contracts: `docs/api-b7-centres.md` and `docs/api-b7-reporting.md` in odel-backend · Figma: page **D7 Centres and dashboards** in
  03 Staff Web; the CI check-in frames in 02 Student Web · routes: `docs/routes.md` (B7 rows)
- Dev-only controls (Swagger, *centre* and *reporting* groups): move a session's time (`POST /api/v1/dev/centre/sessions/{id}/shift`
  `{"minutes":-30}`), refresh the reporting store now (`POST /api/v1/dev/reporting/refresh`, `{"nightly":true}` also decides who is
  inactive). Ask the project owner before using them on the shared Wesley data.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).

**Who is who.** Every role is a real account on Wesley; create or invite the missing ones in section 0.

| Person | Role on Wesley | Does |
|---|---|---|
| Mrs Bisi Ade | Centre coordinator · Akure Study Centre | the centre's pages, the register and check-in |
| Mr Femi Ola | Centre coordinator · two centres (for example Ondo (main campus) and Ibadan) | the centre switcher |
| Mrs Ngozi Adebayo | ODeL admin | change requests, Refresh now, everything the coordinator does for any centre |
| Dr Ronke Afolabi | ODeL director | the dashboards, messages to staff, Refresh now |
| Prof. Bayo Adebayo | Management | read-only overview and reports |
| Prof. Kunle Ade | Lecturer · MTH 211 | receives the director's message |
| Adeola Okafor (WU/ODL/24/0153) | Student, Akure, registered for MTH 211 | checks in |
| Grace Eze (WU/ODL/25/0107) | Student, Akure, **not** registered for MTH 211 | is refused at check-in |

## 0. Setup (ODeL admin)

1. **People & roles**: each person above exists with the role and scope in the table (Centre coordinator, scope *A study centre*; give
   Mr Ola two centres). Invite the missing ones with your `yourname+…@gmail.com` addresses.
2. **Centres**: Akure has a CBT room with 30 computers (call it **CBT Room 1**) and **Hall B** (tutorials and paper exams).
3. **Academic setup → Staffing**: Prof. Kunle Ade lectures MTH 211 this session; the Mathematics department has an HOD.
4. Adeola is registered for MTH 211 this semester; Grace Eze is a student at Akure who is not.
5. The reporting store refreshes every 15 minutes; "inactive" is decided every night. If the numbers are empty (*Not worked out yet*),
   ask the project owner to run the refresh once.

## 1. The centre dashboard (CD-01) · Mrs Ade

1. Sign in as Mrs Ade. You land on **Dashboard**: *Akure Study Centre*, the semester and *Updated n min ago*.
2. Four cards: **Students**, **Fee paid** (with *n not paid*), **Registered** (with *n not registered*), **Active this week** (a
   percentage with the change on last week). Click each one: the students list opens with that filter on (Fee paid → *Fee: Paid*;
   *n not paid* → *Not paid*). Back.
3. The inactive card reads *n inactive students · No activity for 14 days · worked out every night*. **See the list** opens the list
   with *Inactive 14+ days* on.
4. **Today and this week** lists the tutorials and paper exams (room, expected students, *Today*, *Check-in open · n in*, *Saved*);
   **See all** opens In-person sessions. **Computers** shows *n of m working* and which seats are out of service.
5. **Live classes this week**, **Also for you** (Approvals, Exam seats, Payments) link to their own pages.
6. Fee figures are paid / not paid only: no amounts split between the university and the provider anywhere.

## 2. Students, messages and export (CD-02 … CD-03b, CD-08, CD-08b)

1. **Students**: chips *All n · Inactive 14+ days n · Not paid n · Not registered n*; the search box finds a name or matric number as
   you type (try part of a matric number); **Programme**, **Level**, **Registration**, **Fee**, **Activity** and **Sort** apply at once;
   25 a page with *Showing 1–25 of n*. A search with no match says *No students match. Clear the search or a filter.* with a link.
2. **Inactive 14+ days**: tick three rows → the bar reads *3 selected · Message 3 students · Export · Clear*. **Message 3 students** →
   the panel shows *To: 3 students · inactive 14+ days* and *Sent by email and in the portal's bell. No SMS.* Send with a subject and a
   message → *Message sent to 3 students · See delivery*. The three students get the email and a bell item.
3. **Clear**, then **Message these n** (the whole filtered list) → *Message sent to n students*. **See delivery**: one row per student
   with the email status (*Sent*, *Not sent (test address)*, *No email address*) and the bell.
4. Empty subject or message → the field says what is missing.
5. **Excel** and **PDF** download the filtered list (*Export ready · akure-students.xlsx*); with rows ticked **Export** downloads only
   those rows.
6. Open **Adeola Okafor**: registration and courses, fee (*Paid · date · reference*), last active, attendance, tutorials with her marks,
   notes. **Add a note** (2,000 characters at most) → it appears at the top with your name and the time. Notes are never shown to her.
7. **Message Adeola** (CD-08b): *To: Adeola Okafor · WU/ODL/24/0153* → Send → *Message sent to 1 student*.

## 3. Rooms and computers (CD-04 … CD-04h)

1. **Computers**: each room with seats, computers, working, out of service (with *Mark fixed*) and the last check. Click **CBT Room 1**:
   its seats; out-of-service seats are grey.
2. **Mark out of service** → seats `B-07, B-12` (your room's letter), what is wrong, optional *Expected back by* → the panel shows
   *CBT Room 1 exam capacity: 30 → 28 working computers.* → save → *B-07, B-12 out of service · CBT Room 1 now has 28 working (was 30)*.
   A seat that is not in the room → *B-45 is not a seat in CBT Room 1 (B-01 to B-30).*
3. Tap the grey **B-07** (or *Mark fixed* beside it) → *Put B-07 back in service* (fixed on, what was done) → *B-07 back in service ·
   CBT Room 1 has 29 working*. The exam seats page (B5) now counts 29.
4. **Record a check** → *All computers working* → *Check recorded · <date>*; the caption reads *Last checked <date> by Bisi Ade*. Again
   with *Some computers are faulty* and a seat → that seat goes out of service. A date in the future is refused.

## 4. In-person sessions (CD-05 … CD-05d)

1. **In person**: *Upcoming · Earlier · All*. **Add a session**: kind, course, title, room, date, start and end, facilitator, late after
   (minutes), *Tell the students on the list (email and in-app)*. An end before the start, a date in the past or a room already used
   at that time (*Hall B has GST 201 tutorial at that time.*) is refused with what to change.
2. Save → *Tutorial added · n students told*. **Edit** → move the start → *Tutorial changed · n students told*. **Edit → Cancel this
   tutorial** with a reason → *Tutorial cancelled · n students told*; the row reads *Cancelled* with the reason; students get the reason.
3. **Earlier**: a past session's **View** shows the saved register (CD-05d): who was present, late or absent, how (register, scanned the
   QR, typed the code, sent after being offline, corrected), by whom and when. **Correct** on a row → new mark and a reason (required)
   → *Attendance corrected · … is now present*; the correction is listed with who and when.

## 5. Check-in on the projector and on the phone (CD-06c … CD-06g, CI-01 … CI-04)

1. Mrs Ade, from an hour before the MTH 211 revision tutorial starts (ask the project owner to move it to "now" on dev): open it →
   **Open check-in QR** → **Open check-in** (late after 15 minutes). The QR fills the screen with *New code in n s*, the code under it
   (`K7Q 2MX`), *0 of 24 checked in*. **Full screen** for the projector. Earlier than an hour before → *Check-in opens from an hour
   before the start …*.
2. Adeola, on her phone: Home shows *Check-in is open · MTH 211 revision tutorial*. She scans the QR with the phone's camera app (it
   opens the portal) or taps the card → **Scan the code**. Signed out, the portal asks her to sign in first and then checks her in.
   → *You're checked in · You're marked present for MTH 211 revision tutorial · …*. After the late minute it reads *late*.
3. Within 4 seconds the projector shows *1 of 24 checked in* and her name under *Just checked in*.
4. She scans again → *You are already checked in · You checked in at 10:04.* (never a second mark).
5. A photo of the QR sent to a friend and used a minute later → *The code has changed · This code has changed. Scan the code on the
   screen again.*
6. **No camera** (CI-02e): deny the camera when the browser asks → *Camera not allowed. Type the 6-character code shown under the QR
   instead …*; **Type the code instead** → type the code (spaces and capitals do not matter) → checked in. A wrong code → *That code is
   not right …*; five wrong codes in ten minutes → *Too many wrong codes …*.
7. Grace Eze types the code → *You are not on this list · … It is for students registered for MTH 211 at Akure Study Centre.* The
   projector lists *Grace Eze · Not on this tutorial's list*.
8. **Close check-in** → *Check-in closed · n of 24 checked in …* → **Go to the register**. A student scanning now → *Check-in has closed ·
   Check-in for MTH 211 revision tutorial closed at … Ask the coordinator to mark you.*
9. Phone sizes: every CI screen fits 390×844 with large buttons.

## 6. The register, offline (CD-06 … CD-06e)

1. The register lists the 24 students with **Present · Late · Absent** (tap again to clear) and counts *Present · Late · Absent · Not
   marked*. Adeola is already *Present (Scanned the QR)*.
2. Turn the Wi-Fi off (or DevTools → Offline): *You are offline · Keep marking …*. Mark two students. Reload the page while offline is
   not possible; keep the tab open. Turn the Wi-Fi on → *Back online · attendance sent*; the marks show *Sent after being offline*.
   Sending the same batch twice changes nothing.
3. **Save attendance** with some not marked → *n students are not marked · Mark them absent, or go back and mark them.* → **Go back**,
   **Leave them not marked** or **Mark them absent** → *Attendance saved · n of 24 present* and the session reads *n of 24 · saved …*.
   Saving again is not possible; a change is a correction (section 4.3).
4. A paper-exam sitting (CD-06e): Present / Absent and *Script collected* per student; no QR.
5. The director and management can open a register but see no buttons.

## 7. Centre profile and change requests (CD-07 … CD-07c, W-14)

1. **Centre profile**: address, coordinator, phone, opening hours, power backup, rooms and computers with the last check.
2. **Request a change** → *Opening hours* → `Mon–Sat 8:00 am – 7:00 pm`, why → *Request sent* and the banner *Opening hours: change
   requested <date> · waiting for the ODeL office*. A second request for opening hours → *There is already a request for opening hours
   waiting. Withdraw it first.* **Withdraw** works.
3. Mrs Adebayo: **Centres** shows *Change requests n · Review* → **Approve** → *Approved · Akure Study Centre · Opening hours is now …*;
   Mrs Ade's profile shows the new hours and *approved … by …*. **Decline** needs a reason; Mrs Ade sees it. Both get an email and a bell.

## 8. Reports and payments at the centre (CD-09)

1. **Centre reports**: Students list, Attendance, Fee status (paid or not), Engagement; **Show report** → preview table with totals
   and *Updated …*; **Download Excel** / **Download PDF** → *Export ready · …*.
2. **Payments**: Paid / Not paid / Confirming (each opens its list), search, the amount the student paid, never the split.

## 9. A coordinator only sees her centres

1. Mrs Ade opens `/staff/centre?centre=<Lagos centre id>` → *This is not your centre · This is Lagos (Ikeja) Study Centre. You can only
   see the centres you coordinate.*; a Lagos student's record by address → *Kola Obi is a student at Lagos (Ikeja) Study Centre, not
   Akure Study Centre.*; `/staff/dashboard` takes her back to her own Dashboard.
2. Mr Ola: the header has **Centre: Ondo (main campus) ▾**; choosing the other centre changes every page to it.

## 10. The director (DR-01 … DR-08) · Dr Afolabi

1. **Dashboard** (*Programme health*): Students, Fee paid, Weekly active, Results waiting (each opens its list); *Weekly active by
   centre · lowest 6* (bars open the centre); the weekly trend; *Course readiness* rows (each opens DR-03 with its chip); *Results in
   the approval chain* with *Waiting for you*; *Pass rate by centre · lowest 3* → all centres by pass rate.
2. **Refresh now** → *Refresh started …*; again within 5 minutes → *The numbers were refreshed at … You can refresh again from …*.
3. **Centres**: sort, *Needs attention n* (low activity, no coordinator), search, Export. Open the lowest centre: cards against all
   centres, two-line chart, tabs **Courses** and **Students** (read only, least active first). **Message the coordinator** →
   *Message sent to …*.
4. **Course readiness** → *No content for 2 weeks* → MTH 211 → course in detail (weeks, live classes held, activity by centre) →
   **Message lecturer**, tick *Copy the HOD (…)* → *Message sent to Prof. Kunle Ade*. A course with no lecturer offers **Message HOD**
   (the lecturer slot empty → *… has no lecturer this session. Ask the ODeL office to name one on Staffing.*).
5. **Programmes** and **Reports** (Enrolment by centre / programme / level, Attendance, Fee status, Results, Engagement, Students, All
   centres, Course readiness): preview, Excel, PDF.
6. A new session (DR-01b, CD-01b): before anyone registers, the director sees *Week 1 of a new session* with imported / paid /
   registered per centre and the coordinator sees *A new session is starting* with the checklist.

## 11. Management (MG-01 … MG-05) · Prof. Adebayo

1. **Overview**: Students, Study centres, Weekly active against the target, Pass rate (each opens its list), students by faculty,
   quality indicators. **Download overview (PDF)** saves `odel-overview-2026-2027.pdf`.
2. **Centres**, **Programmes**, **Pass rates**, **Reports**: everything reads; downloads work.
3. No *Refresh now*, no *Message* buttons, no edit, cancel, mark or approve anywhere. Any change tried by address or Swagger answers
   *You can view this but not change it.*

## 12. Phones, tablets and keyboard

- Staff pages at 390×844 and 768×1024: tables become cards, the students list keeps its ticks, dialogs fit the window, the QR page
  stacks the code above the counts.
- Student check-in at 390×844: large buttons, the camera fills the width, the code box takes capitals and spaces.
- Keyboard: Tab reaches every mark in the register; Enter sends a form.

## Known differences from the design

See `docs/routes.md` (B7 rows): no SMS or WhatsApp (email and bell); web only (the check-in is a web page); management has no write
buttons; fees are paid / not paid only; rooms are edited by the ODeL office on Centres (not on CD-04); the Help requests tab waits for
D9; "results overdue" is "results pending".

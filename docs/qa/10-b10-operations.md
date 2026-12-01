# QA script · B10 Full operations (dev)

## Purpose

This script tests **phase B10**: everything needed to run a full session without the provider's help. **Mr Kayode Ojo** (exam officer)
makes **MTH 202 · Linear Algebra II** an online proctored exam; **Adeola Okafor** (WU/ODL/24/0153) sits it from home with her camera
on, leaves the page twice and tries her phone too; Kayode reviews the flagged sitting and clears it. Adeola asks for an official
transcript for **MTN Foundation Scholarships**; **Mr Femi Adewale** (Registry) holds it, releases it and signs it; anyone checks its
code. **Dr Ronke Afolabi** (ODeL director) downloads a broadsheet per programme, the reports and the NUC pack. **Mrs Bisi Ade**
(Akure coordinator) books rooms (a clash offers a free room) and logs a centre issue that is assigned and resolved. **Chuka Obi**
(provider) finds a university, switches a feature off, checks platform health and opens a support view. It covers:

- **online proctored exams** (PR-01 … PR-04b, PX-01 … PX-07): rules, camera and browser check, consent, the exam (photos, autosave,
  warnings, time), camera refused, a second device refused, submitted, the review queue with an exam picker, a sitting's timeline and
  photos, clear or refer with a note, the panel outcome, the held score on the score sheet;
- **transcripts** (TR-00 … TR-04, RX-01 … RX-02d): request, status, download, the Registry's list and check, hold, release, reject,
  sign, the public check (TRANSCRIPT or STATEMENT);
- **broadsheet** per programme, level and semester (Excel and PDF); **reports** (assessment completion, results by centre and
  programme) and the **NUC pack** with past packs;
- **centre tools** (CT-01 … CT-05b): the room timetable, bookings once or weekly, move, cancel one or the series, the clash dialog with
  free rooms, a room out of use; the centre issues log (open, assign, resolve, history), every centre's issues for the office;
- **provider console** (SA-01, SA-06 … SA-09): universities search and status, feature switches with `feature_off` wherever the web
  meets it, platform health (no SMS), support view (reason and ticket, read-only banner, 30-minute limit, end, the audit trail).

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff · Students: https://wesley.odel-dev.oyeksglobal.com
- Public check: https://wesley.odel-dev.oyeksglobal.com/verify-results · Provider console: https://odel-console-dev.oyeksglobal.com
- Contract: `docs/api-b10-operations.md` in odel-backend · Figma: pages **D10 …** in 03 Staff Web and 02 Student Web · routes:
  `docs/routes.md` (B10 rows)
- Dev-only controls (Swagger): run the proctoring jobs now (`POST /api/v1/dev/exam/proctoring/jobs/run`), end a support view's time
  (`POST /api/v1/dev/support-views/{id}/expire`). Ask the project owner before using them on the shared Wesley data.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).
A laptop with a camera is needed for section 2; a phone for section 2.6.

**Who is who.**

| Person | Role on Wesley | Does |
|---|---|---|
| Mr Kayode Ojo | Exam officer (MTH 202 on Staffing) | online rules, reviews, decisions, panel outcomes |
| Prof. Kunle Ade | Lecturer · MTH 202 | reads the queue; cannot decide |
| Adeola Okafor (WU/ODL/24/0153) | Student, Akure, registered for MTH 202 | sits the exam, asks for a transcript |
| Chidi Nwosu | Student with results on hold (a conduct case) | is refused a transcript |
| Mr Femi Adewale | Registry | transcripts |
| Dr Ronke Afolabi | ODeL director | broadsheet, reports, NUC pack, every centre's issues; reads proctoring and transcripts |
| Prof. Bayo Adebayo | Management | reads everything; changes nothing |
| Mrs Bisi Ade | Centre coordinator · Akure | room timetable, centre issues |
| Mrs Ngozi Adebayo | ODeL admin | everything the exam officer, Registry and coordinator do |
| Chuka Obi | Provider (console) | universities, feature switches, platform health, support view |

## 0. Setup (ODeL admin)

1. People & roles and Staffing: the people above with their roles; Kayode is MTH 202's exam officer.
2. MTH 202 is a CBT exam with a question bank and draw rules (script 06), not yet published.
3. Akure has **Room 1** and the **Hall**; Adeola and Chidi are registered for MTH 202.

## 1. Online exam rules (PR-03) · Kayode

1. **Exams → MTH 202 → Online exam rules**. Tick *Students sit this exam online from home*; set the window (Lagos time) to start in 5
   minutes and close 30 minutes later → **Save rules** → *The window is shorter than the exam (1 hour).* Make it 3 hours → *Online exam
   rules saved*. The defaults read: a photo every 30 s, flag after 2 minutes without a photo, 300 KB, 3 warnings, 1 tab switch allowed,
   photos deleted after 90 days.
2. Try other values out of range (5 seconds, 0 warnings, 400 days): each box says the allowed range.
3. Publish the exam (script 06). Prof. Kunle Ade opens the same page: it reads, with no **Save rules**.

## 2. The student's online exam (PX-01 … PX-07) · Adeola on a laptop

1. **Exams**: *Online exams (from home)* lists MTH 202 with its window → **Open**. Steps: Camera and browser · The rules · The exam ·
   Submitted.
2. **Camera refused** (PX-01b): click **Check my camera** and choose **Block** → *Your camera is blocked · This exam needs your camera,
   and your browser blocked it. Click the camera icon in the address bar, choose Allow, then check again …*. There is no Start button.
   Allow the camera in the address bar → **Check again** → your picture shows and the rules open.
3. **Consent** (PX-02): **Agree and continue** without ticking → the message says to ask the ODeL office for a seat at your centre.
   Tick and agree → *You are ready to start*.
4. **The exam** (PX-04): **Start the exam**. The header shows the course, *Answers save as you go* then *Saved 1:14 pm*, *Warnings 0 of
   3* and the timer. Your camera is on the right with *A photo every 30 seconds*; the question list shows answered ones in green.
   Answer two questions; wait for *Saved*.
5. **Leave the page** (switch tab, then come back) → *Warning 1 of 3: stay on the exam page. After 3 warnings your exam is submitted for
   review.* Do it again → *Warning 2 of 3*. Each time you leave is one warning (a tab switch is not also counted as leaving the window).
6. **A second device**: on your phone, sign in as Adeola and open the exam → **Carry on** → *This exam is open on another device ·
   Carry on there: you can sit it on one device only. This has been noted for the exam officer.*
7. **Back after leaving** (PX-05): close the laptop tab and open the exam again → *Carry on with your exam* with the time left and
   your warnings; **Carry on** brings your answers back.
8. **Submit** (PX-04d): on the last question **Submit exam** → *Submit the exam? · n questions are unanswered: … You have mm:ss left.*
   → **Go back to the questions** or **Submit now** → *Your exam is submitted*, the receipt (`MTH-ONL-0153`) and *Being reviewed by the
   exam officer*.
9. **Time up**: in another sitting, let the timer reach 0:00 → *Time is up. Your exam was submitted with the answers you had saved.*
10. A third warning in a sitting → *You left the exam page 3 times, so your exam was submitted for review …*.

## 3. Review (PR-01 … PR-04b) · Kayode

1. **Online exam review**: the exam picker (MTH 202 · window), the cards *Sittings · To review · Cleared · Panel cases* (each opens its
   list), chips *To review n · Flagged · Reviewed · Panel cases n · All sittings*, live search by name or matric number, 25 a page,
   *Showing n of m flagged sittings, most serious first.*
2. Adeola's row: *Left the exam twice (1 allowed)*, *Tried to open the exam on another device*. **Review** → the sitting: flags, the
   camera check, consent time, warnings, other devices, the timeline (check, consent, started, switched tab, other device, submitted,
   flagged) and the photos with their times. Click a photo → large, **Previous photo** / **Next photo**. Photo links last 10 minutes:
   reload the page for fresh ones.
3. **Decide**: **Save decision** with no note → *Write what you saw (at least 5 characters).* Clear it with a note → *Cleared · the
   student is told and the score is released*. Adeola gets an email and a bell item; her exam page reads *Reviewed · released for
   marking* with the note.
4. Prof. Kunle Ade opens the sitting: no **Decide**; by Swagger → *Only the exam officer of MTH 202 (or the ODeL admin) decides on a
   flagged sitting.* Dr Afolabi and Prof. Adebayo: read only (*You can view this but not change it.*).
5. Refer another flagged sitting → *Referred to the panel · the score stays held*. **Panel cases** → open it → **Record the panel's
   outcome** (cleared, or marked zero) with a note → *Outcome saved · the student is told in the app*.
6. **Held score**: while a sitting is to review or referred without an outcome, the MTH 202 score sheet shows *Held* in the exam column
   and *Exam held for a proctoring review*, with no Decide button for that row. Clearing it brings the score.

## 4. Transcripts (TR-00 … TR-04, RX-01 … RX-02d)

1. Adeola: **Results → Transcripts** (*My transcripts*). **Request a transcript**: *Official transcript · ₦5,000* or *Student copy (not
   official) · ₦2,000*; delivery *Email (sealed PDF)*, *Courier (printed and sealed) · + ₦3,500* or *Collect at the Registry*. Email
   without the receiver's address → *Write the receiver's email address …*. Send → *Request sent · TRN-0001*, *Being checked by the
   Registry*, the progress steps.
2. Chidi (results on hold) asks → *You cannot request a transcript yet · Results are on hold (a conduct case), so a transcript cannot be
   issued yet. Contact the Registry.*
3. Mr Adewale: **Transcripts** (RX-01): chips *To check n · On hold n · Signed n · Not issued n · All*, live search (name, matric, TRN
   number, receiver), 25 a page. Open TRN-0001: every semester (imported ones marked), CGPA, *covers …*, the checks, *The verification
   code is added when you sign.*
4. **Put on hold** with a reason and a message → *TRN-0001 on hold · Adeola Okafor is told*; Adeola's page shows *On hold* with the
   reason and message. **Release the hold** → back to check. **Sign and issue** → *Signed · verification code TRN-XXXX-XXXX · sent to
   the receiver*; **Open the PDF**. **Do not issue** on another request needs a reason.
5. Dr Afolabi and Prof. Adebayo open the list and requests: no action buttons; by Swagger → read only.
6. Adeola: *Signed and sent*, the code, **Download my copy (PDF)** (watermarked).
7. Public check, signed out: `/verify-results` → type the code → **TRANSCRIPT** and *This official transcript is genuine. Signed for the
   Registrar by Mr Femi Adewale on …*. A statement's code shows **STATEMENT OF RESULT** with GPA. A wrong code → *We could not find a
   document with this code. Check the code on the document.*

## 5. Broadsheet, reports and the NUC pack · Dr Afolabi

1. **Results → Broadsheet**: Department, **Programme** (*Whole department* or one programme), Level, search. The title names the
   programme. **Excel** and **PDF** download (`broadsheet-…-200.xlsx` / `.pdf`, A4 landscape).
2. **Reports**: *Assessment completion* (by centre, programme or level) → **Show report** → its title ends *· waiting for quizzes and
   assignments* and the three columns read "–" until quizzes and assignments arrive. *Results (pass rate)* now has **Centre** and
   **Programme** filters. Excel and PDF.
3. **NUC report pack** → **Build and download the pack** → `nuc-pack-2026-2027.zip` (23 files and a contents list) and *Pack ready … kept
   under Past packs*; **Past packs** lists it with its size, who built it and when; **Download** gives the same zip. Before the first
   reporting refresh it says there is no data yet. Prof. Adebayo can build and download it too; Mrs Ade cannot (her centre's reports
   are under Centre reports).

## 6. Room timetable (CT-01 … CT-02b) · Mrs Ade

1. **Room timetable**: one card per room, Monday to Sunday, tutorials and paper exams (from In person) and bookings; **Previous week**
   / **Next week** / **This week**. Phones show only the days in use.
2. **Book a room**: room, what for (class viewing, mock CBT, meeting, revision, other), course (optional), title, date, times. Book
   Room 1 at the same time as a tutorial → the dialog says *Room 1 has … at that time (…). Free instead: Hall.* with **Use Hall
   instead** → *Hall booked · …*. With no room free → *No other room is free then: choose another time.*
3. **Repeat every week** for 3 weeks → *Hall booked for 3 weeks* (all or nothing). **Move** one → *Moved to …*. **Cancel** with *Also
   cancel every later week of this series* → *3 bookings cancelled*. A reason is required.
4. **Out of use** on Room 1 (*The roof is leaking*) → the card is marked; booking it → *Room 1 is out of use (The roof is leaking).
   Choose another room.* **Back in use**.
5. Dr Afolabi and the exam officer read the timetable (Centres → a centre → Room timetable) with no booking buttons.

## 7. Centre issues (CT-03 … CT-05b)

1. Mrs Ade: **Centre issues**: cards Open / Assigned / Resolved (each opens its list), chips, *Affects exams*, live search. **Log an
   issue** without a title → *Write a short title …*; Power, *Generator down since morning*, room, tick *It affects an exam room in the
   next 7 days* → *Issue logged · the exams unit is told* (the ODeL office and exam officers get an email and a bell item).
2. **Add an update**: *Assigned to someone* without a name → *Write who is fixing it …*; with *Mr Tunde (electrician)* → *Update posted
   · Assigned*. Then *Resolved*. The history lists each step with who, role and time. A resolved issue can be reopened, not assigned.
3. Another centre (`?centre=` of Lagos) → *This is not your centre*.
4. Dr Afolabi, Mrs Adebayo and Kayode: **Centre issues** shows every centre, with a reply (**Add an update**); Mrs Ade is told.
   Prof. Adebayo reads with no update button.

## 8. Provider console · Chuka Obi

1. **Universities**: the search box finds by name, short name or address as you type; chips *All n · Live n · Setting up n · Paused n*;
   25 a page. A new university (script 01) still sets up from the console alone: its first admin signs in to its colours.
2. **Feature switches** (or the university page → **Feature switches**): pick Wesley. Turn **Online proctored exams** off → the dialog
   asks the reason (at least 5 characters) → *Online proctored exams switched off · logged*. *Own video classroom* reads *Not available
   yet* and cannot be switched.
3. While it is off: Kayode's **Online exam review** and Adeola's **Check my camera** both say *Online proctored exams are switched off
   for your university. Ask the ODeL office if you need them.* Turn it back on. Do the same for **Transcripts** (Adeola's request and the
   Registry's list say the same for transcripts).
4. **Platform health**: *All systems working*, Video (Bunny), Payments (Paystack, last webhook), Email (sent, failed in 24 hours), each
   service with uptime over 24 hours and 30 days and its answer time; **Check now**. There is no SMS row.
5. **Support view**: search *adeola* → **View account** → **Start the view** empty → *Write why you need to look (at least 10
   characters).* and *Link the support ticket, like TK-2047.* With a reason and `TK-2047` → the dark banner *Support view of Adeola
   Okafor · read-only · ends 3:44 pm · every view is logged* with the minutes counting down, her account, roles and recent activity.
   **End view** → back to the list (*Support view ended · logged*). After the time (or the dev expire call) the page reads *This support
   view has ended · … Start a new one with a reason if you still need to look.*
6. **Audit trail** filtered to Wesley lists the support view (started, each read, ended) and the feature switch with its reason.

## 9. Phones, tablets and keyboard

- Student exam pages at 390×844: the check, rules and result fit; the exam itself is meant for a laptop or tablet.
- Staff pages at 390×844 and 768×1024: tables become cards, the timetable shows only the days in use, dialogs fit the window.
- Keyboard: Tab reaches every answer, the question list and **Submit exam**; Enter sends a form.

## Known differences from the design

See `docs/routes.md` (B10 rows): no face or ID check (PX-03); no centre-seat request (PX-02b/c), appeal (PX-08) or re-sit booking
(PR-02c); no transcript payment step or courier waybill; no scheduled reports (RP-05) or support report; no incidents (SA-06b…e),
suspend (SA-01c) or releases page; email and bell only.

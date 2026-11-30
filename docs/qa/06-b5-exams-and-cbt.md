# QA script · B5 Exams and CBT (dev)

## Purpose

This script tests **phase B5**. Mr Kayode Ojo (exam officer) builds the CSC 201 Data Structures and Algorithms question bank, imports
questions from the template (fixing two bad rows), approves and locks the bank, sets the CSC 201 exam (objective questions drawn per
student by topic and difficulty, three theory questions of which each student answers two, 90 minutes), previews two papers,
publishes it and puts it on the timetable at Akure Study Centre. Mrs Bisi Ade (Akure coordinator) seats the candidates and sends the
slips; Adeola Okafor (WU/ODL/24/0153) signs in at her seat with her **slip code**, loses the internet for ten minutes without losing
an answer, and submits. An invigilator runs the room from the exam-day console. Objective answers are marked at once; Dr Funmi Bello
marks the theory without names; Dr Grace Ige uploads the GST 201 paper scores. It covers:

- **question banks** (XO-01 … XO-04c): create, topics and review setting, the four question types (single answer, several answers,
  true or false, theory with a marking guide), review (approve, return with a comment, approve all), lock and unlock with a reason,
  file import with the row report (fix a row, skip a row, add);
- **exams** (XO-05 … XO-06): CBT and paper modes, draw rules with the live *enough questions?* check (XO-05b), Section B, the paper
  exam's question paper and print time, publish and unpublish, two sample papers side by side;
- **the timetable** (XO-07 … XO-08c, B24): schedule with the live plan (working computers per centre, a second sitting when a centre is
  full, a special sitting for students with two exams at once, centres that do not run CBT), publish, move, cancel;
- **seats** (CO-01 … CO-03): allocate by matric order, more candidates than computers, not eligible (fee not paid), seat list and seat
  changes, out-of-order seats, invigilators, the attendance sheet, confirm and send slips;
- **the student** (X-01, X-03, E-22): exam timetable, seat, slip code, slip PDF, not eligible;
- **hall computers** (owner decision of 30 Nov 2026): sign-in works only on a computer set up for the room with the invigilator's
  setup code; a computer that is not set up, a wrong or run-out code, removing a computer; a removed computer's unsent answers (owner
  decision of 30 Nov 2026: what was saved there before the removal is kept, anything typed after is refused);
- **the exam hall** (X-10 … X-16b, E-25 … E-31) on a centre computer at **1366×768**: sign-in, wrong details, wrong centre or time,
  the paper downloaded first, the navigator, flags, the server's clock, five minutes left, **offline answering**, reload / power cut,
  time up online and offline, submit and the receipt, submitted while offline;
- **the console** (CO-04 … CO-06b, XO-10, XO-10b): start with candidates missing, every seat live, offline seats, pause and resume,
  extra time (room and one candidate), move a candidate, end one candidate, incidents, end the room, the session report;
- **absentees and make-ups** (XO-09c), **marking** (XO-09, LX-01, LX-02) and **paper scores** (LX-03 … LX-04e);
- the centre's **Runs CBT** switch and the new **Invigilator** role on People & roles;
- **messages**: email, bell and push only (no SMS).

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff (Mr Kayode Ojo exam officer; Mrs Bisi Ade coordinator; Dr Funmi Bello lecturer;
  Mrs Ngozi Adebayo ODeL admin)
- Students: https://wesley.odel-dev.oyeksglobal.com/exams (Adeola Okafor)
- Exam hall: the room's **hall link** from the console (`https://wesley.odel-dev.oyeksglobal.com/exam-hall?room=…`)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contracts: `docs/api-b5-exam.md` and `docs/api-b5-cbt.md` in odel-backend · Figma: page **D5 Exams and CBT** in 03 Staff Web, 02
  Student Web and 01 Student Mobile · routes: `docs/routes.md`
- Dev-only controls (Swagger, *cbt* group): move cbt-service's clock (`PUT /api/v1/dev/cbt/clock` `{"advanceMinutes":80}`; reset with
  `DELETE`), run the jobs now (`POST /api/v1/dev/cbt/jobs/run`: time up, auto-end, late syncs), override one student's fee answer
  (`PUT /api/v1/dev/cbt/fee-status`). Ask the project owner before using them on the shared Wesley data.

**Dev conventions.** Every dev password is `Odel123!`; every staff two-step and console code box accepts `159753`. **Slip codes are
not covered by that code**: they are exam credentials; read Adeola's from her slip email or her Exams page.

## 0. Setup (ODeL admin)

1. Sign in as the ODeL admin. **Centres** → Akure Study Centre: the profile shows **Runs CBT** switched on with *Computer-based exams can
   be timetabled here · 60 computers*. Switch it off and on: it saves at once. Lagos (Ikeja) is on too; a centre without computers
   says *No room here has computers yet* when switched on.
2. **People & roles** → Invite: the role list has **Invigilator** with the scope *A study centre*. Invite **Mr Segun Adeyemi**
   (`yourname+invigilator@gmail.com`) as Invigilator · Akure Study Centre. The person sheet reads *Invigilator · Akure Study Centre*.
3. If Mr Kayode Ojo does not exist yet: invite him as **Exam officer** (scope Faculty of Science) and name him CSC 201's and GST 201's
   exam officer on **Academic setup → Staffing**. Dr Bello lectures CSC 201; Dr Grace Ige lectures GST 201; Mrs Bisi Ade coordinates
   Akure. Adeola is registered for CSC 201 and GST 201 and her fee is **paid**; pick one other Akure student whose fee is **not paid**.

## 1. Question banks (XO-01 … XO-03d)

1. Sign in as Mr Ojo. The menu shows **Question banks**, **Exams**, **Exam timetable**, **Exam day**, **Marking**. Question banks:
   four cards (courses, questions, awaiting review, locked) and a row per course: questions, topics, easy / medium / hard, review,
   last change, status (*No bank yet*, *Open*, *Locked for exam*).
2. **Create a bank** → CSC 201, topics *Arrays*, *Linked lists*, *Stacks and queues*, *Trees* (one per line), review on → the bank opens
   with *CSC 201 question bank created*. Try a second bank for CSC 201: *CSC 201 already has a question bank. Open it from Question banks.*
3. **Add question** for each type: single answer (mark one correct; none → *Mark the correct answer.*), several answers (one tick →
   *Mark at least two correct answers, or make it a single-answer question.*), true or false, theory with 15 marks and a marking guide
   (points adding to 12 → *The marking guide adds up to 12 but the question carries 15.*). Each saves as *awaiting review*.
4. Sign in as Dr Bello (lecturer): she can add questions to CSC 201 but has no Approve, Lock or Settings.
5. Back as Mr Ojo: chip **Awaiting review (n)** → open a question → **Return to author** with *Option C is also true; reword it.* → it
   shows *Returned*; Dr Bello gets a bell item and an email. Open another → **Approve** → *Question n approved* with a link to the next
   one awaiting review. **Approve all n** approves the rest.
6. Filters (topic, type, difficulty) and the search box (words or a question number) narrow the list as you type; **Settings** edits
   topics (a topic with questions cannot be removed: the bin is greyed) and the review switch.

## 2. Import from a file (XO-04, XO-04c)

1. **Import from a file** → **Download the template** (CSV with two example rows). Fill 60 rows; make two bad on purpose: topic
   *Tree* (not *Trees*) and a single-answer row with no answer. Also try an `.xls` file → *Save the file as .xlsx or CSV and upload that.*
2. **Check the file** → cards *Rows in file 60 · Ready to add 58 · Need fixing 2 · Skipped 0*; **Rows to fix (2)** lists *Topic “Tree”
   is not in this bank (did you mean “Trees”?)* and *No correct answer selected*. A row equal to a question already in the bank says
   *Same as question 141 already in the bank*; the same question twice in the file says *Same as row 12*.
3. **Fix row n** → choose *Trees* → **Check the row again**: it moves to ready. **Skip** the other. **Add 59 questions** → *59 questions
   added · awaiting review* with a link to them. Approve them (Approve all).

## 3. Lock and set the exam (XO-02c, XO-05 … XO-06)

1. **Lock for exam** (optionally a *Locked until* date) → *CSC 201 bank locked for the exam*; the banner says nothing can change; Add,
   Import and Settings disappear. Dr Bello cannot add either: *The CSC 201 bank is locked for the exam. Ask the exam officer to unlock it.*
2. **Exams** → **Set an exam** → CSC 201, *CBT at centres*. (A course without a bank: *… has no question bank yet. Create it in
   Question banks first.*)
3. Section A: add the four topics; type counts (e.g. 4 easy, 4 medium, 2 hard each). The bank's count is in brackets; ask for more
   than it has → the box turns red and the summary says *Not enough questions · The bank has only 6 hard Trees questions; lower the
   count or add questions.* Changes save by themselves (*Saved*).
4. Section B: tick three theory questions, *Each student answers 2 of 3*. Summary: *40 objective per student + 2 of 3 theory · 70 marks*.
5. **Preview two papers** → two samples side by side, correct options highlighted, *(C in the bank)* where options were shuffled, and
   *n of 40 objective questions are the same in both*. **Draw another** replaces one sample.
6. **Publish exam** → confirm → *CSC 201 exam published. Schedule its sittings on the exam calendar.* With the bank unlocked publishing
   says *Lock the CSC 201 bank first, …*; with too few questions it lists the problems.
7. GST 201: **Set an exam** → *Paper at centres*: upload the question paper (PDF), *Out of 70*, *Centres may print from*, *Scores due*;
   publish → Dr Grace Ige is emailed that scores are due.

## 4. Timetable (XO-07 … XO-08c, B24)

1. **Exam timetable** → **Schedule a sitting**: exam CSC 201, a date (use **today** for the hall test, at least 40 minutes ahead), time.
   **The plan** fills in as you choose: per centre the candidates and working computers (*Fits* or *4 short*), busy rooms, centres
   that do not run CBT (*12 students at Ondo Study Centre: their centre does not run CBT …*), students with another exam at the same
   time (carry-overs) with a special sitting time, and *Every candidate has a computer and no one has two exams at once.*
2. **Save sitting** → the sitting page (draft). **Publish and tell students** → *Published · n students told · m not eligible told to
   pay*. Students get *cbt.timetable_published* (seat to follow); the unpaid student gets *cbt.not_eligible*; Mrs Ade *cbt.allocate_seats*.
3. **Move** a test sitting (new date, message) → *Moved · n students told*; **Cancel sitting** another. Both are refused once a room has
   started.

## 5. Seats (CO-01 … CO-03) and the student's slip (X-01, X-03, E-22)

1. Sign in as Mrs Ade. **Exam seats**: CSC 201 *Needs allocating*. **Give seats** → **Allocate seats (n)** → *n seated in Room 1 · 1
   not eligible*. More candidates than working computers → the extra stay under *Waiting for a seat* with *n more candidates than working
   computers. Ask the exams unit for a second slot.*
2. **Out-of-order seats** → `A-27` (*Monitor broken*); `A-99` → *A-99 is not a seat in Room 1 (A-01 to A-60).*; a seat already given →
   *… is given to …. Move her first.* **Seat list** → change a candidate's seat (taken seat → *seat_taken* message).
3. **Invigilators** → tick Mr Segun Adeyemi → saved. **Attendance sheet** downloads the PDF (seat, matric, name, signature column).
4. **Confirm seats and send slips** → *Seats confirmed · n slips sent*. Adeola's email has her seat and slip code (e.g. `K7Q-2MX`).
5. As Adeola: **Exams** lists CSC 201 with date, *Akure Study Centre · Room 1 · Seat A-14*, the **slip code** and **Download slip
   (PDF)**. As the unpaid student: *You cannot sit exams yet … Pay your 2026/2027 · 1st semester fee …* and *Not eligible* on the row.

## 6. Exam day: the console and the hall (CO-04 … CO-06b, X-10 … X-16b, E-25 … E-31)

Use two computers (or two browser windows): the **console** signed in as Mr Adeyemi (invigilator) and the **hall** on a laptop sized
1366×768 (or full screen). Keep the laptop on Wi-Fi you can switch off.

1. Mr Adeyemi: **Exam day** → the CSC 201 room → **Hall link** → **Copy link**; open it on the hall computer. A computer that has not
   been set up shows **This computer is not set up for this room** · *Ask the invigilator to set it up.* with the centre and room, and a
   **Setup code** box (no sign-in form).
   - Open the same link in a private window on **another** laptop (or at home): the same screen. The room link alone never reaches the
     sign-in form.
2. **Set up the computer** (needs the internet; the screen says so). Console → **Computers** card (*No computers set up yet*) →
   **Set up a computer**: a large code like `RPH 7FR` (readable from the back of the room), a QR code, and *Works on any number of
   computers for 9:59 more (until 10:15 am)*. The dialog fits the window.
   - Hall: type `159753` → *That setup code is not right. Check it on the invigilator's screen and type it again.* (the dev code is not a
     setup code).
   - Type a code from the console that is more than 10 minutes old (or press **New code** and wait) → *That setup code has run out
     (a code works for 10 minutes). Ask the invigilator for a new code.*
   - Type the current code (small letters are fine) and seat `A-14` → **Set up this computer** → the sign-in form with *This computer is
     set up for Akure Study Centre · Room 1 (A-14) until …*; at the foot *Computer A-14 · set up until …*. Set up a second computer
     (A-15) with the same code. The console card reads **2 computers set up**; **See computers** lists A-14 and A-15 (when set up, last
     used, runs out). Reload the hall page: it stays set up. The exam officer (Mr Ojo) sees the list but has no **Set up a computer**.
3. Hall: the course, time, centre and room and the sign-in form. Wrong slip code → *That matric number and slip code do not match. Check your slip, or ask the invigilator.* (five wrong tries
   in 15 minutes → *Too many tries. Ask the invigilator to help you sign in.*). A student booked at Lagos (Ikeja) → *You are booked at
   Lagos (Ikeja) Study Centre … only the exams unit can move you.* Too early → *Your CSC 201 exam is … Sign-in opens at ….*
4. Adeola signs in with her matric number and slip code → *You are signed in, Adeola · Your paper (43 questions: 40 objective and the 3 theory questions, of which she answers 2) is downloaded and saved
   on this computer …* · *Waiting for the invigilator to start…*.
5. Console: the tiles (expected, in progress, offline, not started, submitted, absent) and every seat; A-14 shows *Signed in*.
   **Start the exam** → the confirm says who is not here yet → **Start now**. Within seconds the hall shows **Question 1**.
6. Hall: answer 20 questions with the mouse and with the keyboard (A–D choose, ← → move, F flag); flag two; the navigator colours
   answered questions and marks flags; the pill reads **All answers saved**. The timer counts down from the server's clock.
7. **Switch off the Wi-Fi** on the hall computer. The black bar says *No internet. Keep going: your answers are saved on this computer …*
   and the pill *Offline · n saved here*. Keep answering for **ten minutes**. On the console A-14 turns **Offline** after about a minute.
8. Still offline, **reload the page** (or close the lid and reopen, E-30): the hall opens again and asks *Welcome back, Adeola* → type the
   slip code → **Sign in and carry on** → the same question, every answer still there.
9. **Switch the Wi-Fi back on**: *Back online · n saved changes sent to the server.* (answers and flags); the pill returns to *All answers saved*; the console
   shows A-14 *In progress* again with her answered count.
10. Console actions: **Pause room** (*Power cut*) → the hall shows *The exam is paused … Your time has stopped*; **Resume room**.
   **Extra time** 15 minutes for the room; open a seat → **Extra time** for one candidate (E-31) → her timer grows. **Log incident**
   (power cut, computer fault, with a note) → it appears in Incidents. **Move to another seat** (A-36, *Computer froze*) → the old
   computer says *You signed in on another computer …*; she signs in at A-36 (a set-up computer: set A-36 up first) and her clock waited
   for her.
   **Remove a computer** while a candidate writes on it: **See computers** → **Remove** on her computer → the confirm says she is
   writing there and her clock pauses → **Remove computer** → *Computer A-15 removed. … the clock is paused until … signs in on another
   set-up computer.* Within seconds that hall shows **This computer is not set up for this room** with *The invigilator removed this
   computer from the room at 9:42 am. … Ask the invigilator which computer to use …*; she signs in on another set-up computer and carries
   on with every answer that had reached the server. The count drops by one; an incident (*Computer fault*) is logged. The removal
   message on the console now ends *Changes saved on it before now are still accepted when it sends them; anything typed on it after
   now is refused.*
   **A removed computer's unsent answers** (owner decision of 30 Nov 2026; contract docs/api-b5-cbt.md §5 "Changes the removed computer
   had not sent yet"). Two set-up computers, A-15 and A-16; Tolu signs in on A-15 and answers questions 1–3 (pill *All answers saved*).
   a. **Switch A-15's Wi-Fi off.** Answer questions 4 and 5 (pill *Offline · 2 saved here*). Note the time.
   b. On the console **Remove** A-15. Back on A-15 (still offline, it has not heard yet) wait a few seconds and answer question 6.
   c. On A-16 Tolu signs in: *Your 3 answers are on this computer now*. Open question 4 and choose a **different** option than on A-15;
      wait for *All answers saved*.
   d. **Switch A-15's Wi-Fi back on.** Within 10 s A-15 shows **This computer is not set up for this room** with *The invigilator
      removed this computer from the room at … 2 changes saved here before then were sent to the server: they carry on on the computer
      you move to. 1 change made here after the removal was not accepted. Ask the invigilator which computer to use …*. No question can
      be answered on A-15 any more.
   e. On A-16 (refresh or open question 5): question 5 shows A-15's answer; question 4 keeps the **A-16** answer (the later one wins:
      decided by the server, not by the computers' clocks or the order they arrived); question 6 is not answered. The answered count
      is 5, not 6 (answers, not changes or flags).
   f. Reload A-15: the message stays and nothing is sent or counted twice.
   g. A-15 with no internet when it is told (switch it off again right after the removal, before it syncs, then back on later): it
      shows *… n saved changes are still waiting to be sent. Leave this computer on and connected …* and sends them by itself when
      the internet is back (every 10 s), then the summary as in d.
   h. Edge cases (straight to the API, see the contract): from a computer the server does not know → `403 computer_not_set_up`; from
      another room's computer → `403 computer_other_room`; another set-up computer holding A-15's old token → a bare
      `401 computer_removed` and nothing is taken. After Tolu's exam is handed in, anything A-15 still sends is refused (counted as
      *refused for another reason* in the report).
11. Five minutes before her end the hall turns amber: *Five minutes left. Check your answers: the exam submits by itself …* (E-27; use the
   dev clock to get there quickly).
12. **Submit exam** → the confirm lists unanswered and flagged questions → **Submit exam** → *Exam submitted* with the **receipt code**
    (e.g. `CBT-8Q4K-2219`); the receipt email (*cbt.submitted*) arrives. Signing in again → *You have already submitted CSC 201 …*.
13. **Time up offline** (E-28, X-16b): a second candidate signs in on another computer, answers a few, switches the Wi-Fi off and waits
    for the end (or move the dev clock). The hall shows **Time is up** · *There is no internet, so your last n changes are kept safely on
    this computer …* with the receipt code. End the room on the console (**End the exam**, a reason if time is not up) → the report says
    *Answers are waiting from 1 seat …* (CO-06b). Switch the Wi-Fi on → the hall shows **Exam submitted**; the report turns to *Every
    answer is on the server.*
14. Session report: **PDF** and **CSV** download; a candidate who never signed in is **Absent**. After step 10's removed-computer run, the
    report (console card, PDF line *Removed computers*) says *3 changes were sent from a removed computer after it was removed: 2 accepted
    (made before the removal), 1 of them already changed again later (on the new computer), so the later answer stands; 1 refused because
    it was made after the removal.*; the CSV *notes* for Tolu say *From a removed computer: 2 changes accepted (1 replaced by a later
    answer), 1 refused (made after removal)*. *answers on the server* counts questions answered (5 for Tolu), never changes or flags.
    With no removal the PDF line reads *No changes came from a removed computer.* and the console shows no card.
15. Mr Ojo: **Exam day** shows every centre's room live (writing, offline, submitted, last sync, incidents); opening a room is read-only:
    *You are watching this room. Its invigilators and coordinator run it.*

## 7. Absentees and make-ups (XO-09c)

1. Mr Ojo: **Exam timetable → Absentees**: the absent candidate with *Missed*. Tick → **Book a make-up** (date, time) → the make-up sitting
   is created; publish it, Mrs Ade seats and confirms it, the student gets a new slip code and *Missed · make-up …* on her Exams page.

## 8. Marking (XO-09, LX-01, LX-02) and paper scores (LX-03 … LX-04e)

1. Mr Ojo: **Marking**: cards (exams sat, objective marked, theory marked, paper scores in) and a row per exam; **Remind** the lecturer
   (twice within the hour → *… was reminded less than an hour ago*).
2. Dr Bello: **Marking** → CSC 201: per theory question answered, marked and average. **Start marking** → *Candidate C-4471 (names are
   hidden)*, the answer with its word count, the marking guide with a box per point, the total, a private comment. Points above a
   point's marks turn red; **Save and next script** moves on. When every answer is marked, **Submit scores** → marking complete; names
   show from now on and Mr Ojo is told.
3. Dr Ige: **Marking** → GST 201 → **Upload paper scores** → **Download the sheet** (registered students). Fill it with one score 74 and
   one matric number that is not registered, leave one student out, write `ABS` for another. Upload → *Rows with errors*: *Score is above
   70*, *Not registered for GST 201 this semester*; **Fix** one (68) and **Skip** the other. *Registered but missing*: choose **Absent
   (0)**, **Incomplete** or **Type a score** for each; **Add n scores** stays off until every missing student has a decision → *n scores
   added · n absent · n incomplete*.

## 9. Phones, tablets and keyboard

- Staff pages at 390×844 and 768×1024: tables become cards, dialogs fit the window with the buttons visible, the plan and the console
  seats wrap. The exam hall is for the centre's computers (1366×768 and larger); on a phone it keeps its desktop layout.
- Keyboard: every staff form works with Tab and Enter; the hall answers with A–D, moves with the arrows, flags with F.

## Known differences from the design

See `docs/routes.md` (B5 rows): no "Online from home" mode (B10), no SMS. Answers (objective and theory) and flags for review now resume on
another computer after a move or a dead computer: the hall sign-in returns what the server holds.

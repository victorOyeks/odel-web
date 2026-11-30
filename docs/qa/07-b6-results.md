# QA script · B6 Results (dev)

## Purpose

This script tests **phase B6**. CSC 201 Data Structures and Algorithms' coursework and exam scores meet on **Dr Funmi Bello**'s score
sheet: the exam scores come from the B5 marking (CBT or paper), the coursework is typed or uploaded. One exam score is missing; she
marks it, previews and submits, and the sheet locks. **Prof. Kehinde Adeyemi** (HOD, Computer Science) returns it once with a comment;
she fixes one score, answers him and resubmits. It then passes the HOD, the faculty board (**Prof. Aisha Lawal**, dean of the Faculty
of Science), the ODeL director (**Dr Ronke Afolabi**) and Senate (recorded by **Mr Gbenga Adewale**, Registry, with the minute
reference). Dr Afolabi publishes; **Adeola Okafor** (WU/ODL/24/0153) sees her GPA and CGPA, a carry-over and her statement with its
verification code; the results go to the university portal, where one record is rejected until it is fixed. Later **Dr Musa Lawal**
asks to change Adeola's CSC 203 exam score; the HOD approves, the director signs off, her GPA and CGPA change at once and Senate notes
it. It covers:

- **score sheets** (RS-01 … RS-06c): the lecturer's list, the sheet (exam from B5 read-only, coursework typed or uploaded with a row
  report), missing scores flagged and never counted as zero (RS-02b), Absent or Incomplete (RS-02c), live totals and grades, preview
  (RS-03), submit with a confirm and the lock (RS-04, RS-05), returned, fix, answer and resubmit (RS-06 … RS-06c);
- **approvals** (RS-08 … RS-13c): the inbox per role with a summary line per group, review one course (RS-08b), approve one course or
  a whole department / faculty with a confirm, return with a comment (always to the lecturer), the department broadsheet (RS-09), the
  final-level broadsheet with graduation flags (RS-09c), the faculty and university summaries (RS-12, RS-13);
- **Senate** (RS-17 … RS-17c): approved for all or some sheets, not approved with what Senate asked for, changes noted;
- **publishing** (RS-15 … RS-15h): now or at a set time, cancel a schedule, released vs held counts, holds for a conduct case or at the
  university's request (never for fees), release;
- **the portal** (RS-16 … RS-16d): batches, records, reasons, retry, the portal file (CSV);
- **change requests** (RS-07, RS-07b, RS-11 … RS-11d), the **audit trail** (RS-14) and the **approval order** setting;
- **the student** (G-01 … G-04b, E-32 … E-34b): not out yet, results with GPA / CGPA / carry-overs, the statement PDF and its code, CGPA
  history, progress to graduation, held (G-01b / G-01c), probation (E-33), corrected (E-34), the Home card;
- the public **statement check** at `/verify-results` (no sign-in);
- **messages**: email, bell and push only (no SMS).

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff → **Results** in the menu
- Students: https://wesley.odel-dev.oyeksglobal.com/results (Adeola Okafor)
- Statement check (public): https://wesley.odel-dev.oyeksglobal.com/verify-results
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract: `docs/api-b6-results.md` in odel-backend · Figma: page **D6 Results** in 03 Staff Web and 02 Student Web · routes:
  `docs/routes.md` (B6 rows)
- Dev-only controls (Swagger, *results* group): the test portal's "course not on the portal" list (`PUT /api/v1/dev/results/portal`
  `{"unknownCourses":["MTH 211"]}`), run the scheduled-publishing job and the portal retry now (`POST /api/v1/dev/results/jobs/run`
  `{"now":null}`). Ask the project owner before using them on the shared Wesley data.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).

**Who is who.** Every role is a real account on Wesley; create or invite the missing ones in section 0.

| Person | Role on Wesley | Does |
|---|---|---|
| Dr Funmi Bello | Lecturer (CSC 201) | the CSC 201 sheet |
| Dr Musa Lawal | Lecturer (CSC 203) | the CSC 203 change request |
| Prof. Kehinde Adeyemi | HOD · Computer Science | the HOD step, the broadsheet, changes' first approval |
| Prof. Aisha Lawal | Dean · Faculty of Science | the faculty board step |
| Dr Ronke Afolabi | ODeL director | the director step, publishing, holds, change sign-off, portal, audit |
| Mr Gbenga Adewale | Registry | Senate's decision and Senate noting changes |
| Mrs Ngozi Adebayo | ODeL admin | setup, the approval order; records Senate when there is no Registry officer |
| Adeola Okafor (WU/ODL/24/0153) | Student, B.Sc. Computer Science 200L, Akure | her results |

## 0. Setup (ODeL admin)

1. **People & roles**: make sure each person above exists with the role and scope in the table (invite the missing ones with your
   `yourname+…@gmail.com` addresses). The role list has **Dean** (scope *A faculty*) and **Registry** (scope *Whole university*).
2. **Academic setup → Staffing**: Dr Bello lectures CSC 201, Dr Lawal CSC 203 this session. **Grading rules**: the 5-point default
   (coursework 30, exam 70).
3. CSC 201's exam is marked in B5 (script 06: *Marking complete*), with one registered student who never sat (absent). Adeola is
   registered for CSC 201, CSC 203 and STA 201 at least, and her earlier semesters are imported (if not: ask the project owner to load
   them through `POST /api/v1/results/history/imports`).
4. **Results → Approval order** (ODeL admin): HOD → Faculty board → ODeL director → Senate. Untick a step and save: it saves (or says
   *n sheets are being approved. Change the order when they are approved or returned.* if sheets are in the chain). Put it back.

## 1. The score sheet (RS-01 … RS-02c) · Dr Bello

1. Sign in as Dr Bello (role Lecturer). **Results** → *My result sheets*: a row per course with students, coursework in, exam in · missing
   and the status (*Draft*). The search box and the Status filter narrow the list as you type.
2. Open **CSC 201**. Under the title: *coursework out of 30 + exam out of 70 · CA typed · exam from the exam marking (CBT or paper)*; cards Students,
   Graded, Missing, Pass rate. The exam column has **no box** where the CBT gave a score (a lock icon): those cannot be typed over.
3. **Missing scores (n)** lists each student with something missing: *Absent from the exam*, *Exam score missing* or *No coursework*.
   A missing score is never 0: the row's grade says *Pending*.
4. Type a coursework of **31** → red: *Coursework is out of 30: enter 0 to 30 (halves allowed).* Type **17.5** → it saves when you leave
   the box; Total and Grade update as you type.
5. **Coursework template** downloads `matric_number,full_name,ca` with every student. Fill it; add one unknown matric, one score of 35,
   and leave one student out. **Upload coursework** → **Check the file** → *n ready · 2 need fixing · 1 student not in the file*;
   **Rows to fix** names *No student with matric number … is on this sheet* and *Coursework is above 30*. **Add n scores** → *Coursework
   added for n students; 2 rows left out*. Nothing changed before you pressed it.
6. **Decide for …** on the absent student: three choices — *Enter the exam score* (only where the CBT has none), *Absent with an approved
   reason: Incomplete (I)*, *Absent without a reason: 0 for the exam* (shows the total and grade it gives). Choose **Absent without a
   reason** → *… marked absent: 0 for the missing exam*.
7. Search the sheet by name, matric number or centre; tick *Only rows with something missing*; the table pages 25 at a time.
8. Phone (390×844): each student is a card with the two boxes; the decide dialog fills the screen with its buttons visible.

## 2. Submit and the lock (RS-03 … RS-05)

1. While something is undecided, **Preview and submit** → tick the box → **Submit** → *n students have something missing (1 exam score,
   1 coursework). Enter the score or choose Absent or Incomplete for each.*
2. With everything decided: **Preview and submit** shows Graded, Missing, Pass rate, Average, the grade spread and each decision;
   **Submit** stays off until *The scores are final …* is ticked → **Submit** → *Submitted · with the HOD. The sheet is locked.*
3. The boxes are gone; the banner says *With the HOD · the sheet is locked*; the timeline reads *Submitted by Dr Funmi Bello · <date>*.
4. Prof. Adeyemi gets an email and a bell item (results waiting).

## 3. Return and resubmit (RS-08 … RS-10, RS-06 … RS-06c)

1. Sign in as Prof. Adeyemi. **Results** opens **Results approvals · Head of Department**: cards (sheets waiting, groups, students,
   change requests) and **Department of Computer Science** with its summary *n of m courses in · k waiting · x students*, the course
   rows (lecturer, students, pass rate, waiting for, flags such as *Pass rate 41%* or *1 incomplete*) and **Broadsheet**, **Return…**,
   **Approve Computer Science**.
2. **Review** CSC 201: the read-only sheet with *With the HOD: your step*. **Return…** → **Return CSC 201** with no comment → *Say what
   needs fixing (at least 5 characters).* Write *Chidinma Okeke's special-slot exam has now been marked (51/70). Please replace the
   Absent before resubmitting.* → **Return CSC 201** → the sheet shows *Returned by the HOD*. Dr Bello gets an email and a bell item.
3. Dr Bello: the sheet has a red banner with the comment and is editable again. Type the exam score **51** for that student (allowed:
   the CBT has no score for her) → the row shows **Changed since the return** and *was CA … · exam — · … F (absent) → … A* (old → new).
   Reload the page: the marker stays (the server keeps it). Rows she did not touch have no marker.
4. **Preview and resubmit** → *Your answer to Prof. Kehinde Adeyemi* (*Okeke's make-up exam is now in (51).*) → tick → **Resubmit** →
   *Resubmitted · with the HOD*. The timeline keeps the return, his comment and her answer.
5. Prof. Adeyemi: **Results** → the CSC 201 row has the flag *Changed since the return: 1 student*; **Review** → the student's row shows
   **Changed since the return** with the old and new values.

## 4. Approvals to Senate (RS-08b, RS-09, RS-12, RS-13, RS-17)

1. Prof. Adeyemi: **Review** CSC 201 → **Approve CSC 201** → it goes to *With the faculty board*. **Broadsheet**: Computer Science 200L,
   a column per course (total and grade, *Pending* while missing), units, GPA, CGPA (*provisional until results are published*) and
   flags (*Carry-over: STA 201*, *Probation*); cards Students, Courses in, Pass rate, On probation; **Export (CSV)**; filters Department
   and Level apply at once; the search box finds a student; 25 a page.
2. Choose **Level 400** (if there are final-year sheets): a fifth card **Eligible to graduate n of m**, flags *Eligible · Second class
   upper* / *Not eligible · 1 carry-over*, and **Export graduation list** (RS-09c).
3. Prof. Aisha Lawal (Dean): **Results** → the departments waiting for the faculty board; **Summary** lists the faculty's departments
   (sheets, approved past her step, students, pass rate, probation, status); a department opens its broadsheet read-only (RS-09d).
   **Approve Computer Science** → the confirm (*… go to the ODeL director. The sheets lock at your step …*) stays off until *I have looked
   at the sheets and the flags* is ticked → *1 course sheet approved · with the ODeL director*.
4. Dr Afolabi: **Results** → **Faculty of Science** → **Approve Faculty of Science** with the same confirm → *… waiting for Senate*.
   **Summary** shows a row per faculty; a faculty opens its departments.
5. Mr Adewale (Registry): **Results** opens **Senate approvals**: sheets waiting per faculty, students, decisions recorded, changes to
   note; the waiting sheets are listed under a heading per faculty and department (*Faculty of Science · Computer Science · n sheets ·
   n students*), each course with its lecturer, students, pass rate and how long it has waited. **Record Senate approval** without a minute reference → *Enter Senate's minute reference, for example SEN/2027/04/12.*; a
   meeting date in the future → *The meeting date cannot be in the future.* Fill **SEN/2027/04/12** → *Senate approval recorded · n
   course sheets ready to publish*. Dr Afolabi gets an email and a bell item.

## 5. Publish (RS-15 … RS-15h) · Dr Afolabi

1. **Results → Publish and holds**: cards Course sheets approved, Released, Held (*n conduct cases · n at the university's request*),
   Students; the note *Held results are never for fees …*; what is still in approval; **Held results** with Release per row.
2. **Hold a student's results…**: type a name or matric (the list narrows as you type; Mr Adewale (Registry) and Mrs Adebayo can
   search too; a student already held shows *Already held* and cannot be chosen), choose *Held at the university's request* or
   *Exam conduct case not yet decided*, write a note → **Hold results** → *Held · … is told her results are held and why*. There is no
   fee option (the API also refuses one with *Results are held only for a conduct case or at the university's request, never for fees.*).
3. **At a set date and time** → tomorrow 8:00 am → **Schedule for …** → the confirm → **Schedule** → banner *Results will be published on
   … · 8:00 am* with **Cancel schedule**. Cancel it.
4. **Now** → **Publish to n students** → the confirm (*… told by email, push and in the app … cannot be undone*) stays off until *I have
   checked the n held students* is ticked → **Publish now** → *Published · n students told · n held*. Each released student gets an
   email, a bell item and a push (E-32); students on probation get E-33 too.

## 6. The student (G-01 … G-04b) · Adeola

1. Before publishing, **Results** says *Your results are not out yet* with the three steps (lecturers submit scores, approvals, published)
   ticked as they happen, and her CGPA so far.
2. After publishing: Home shows **Your 2026/2027 · 1st semester results are out · GPA … · CGPA …**. **Results** → cards GPA, CGPA, Units,
   Standing; the carry-over banner (**Carry-over: STA 201**); a row per course with CA, exam, total, grade and point. On a phone the
   courses are cards.
3. **Statement of result**: **Download statement (PDF)** (university header, her details, the courses, GPA, CGPA, standing and the
   verification code with the check address); the code (e.g. `ODR-7K2M-X9QP`) with **Check it at /verify-results**.
4. **CGPA history**: every semester (earlier ones from the university's records) with GPA and the CGPA after it; the platform semester opens
   its results. **Progress**: units passed of the programme's total, carry-overs with *Register it again when it is next offered*.
5. Sign out and open **/verify-results** → enter her code → *This statement is genuine.* with her name, matric, semester, GPA, CGPA and
   issue date. A wrong code → *We could not find a statement with this code. Check the code on the statement.*
6. **Held** (G-01b / G-01c): hold another test student's results after publishing (section 5.2): she sees *Held by the university* (or
   *Results held: exam conduct case*) with what to do; **Release** → she sees her results and is emailed.
7. **Probation** (E-33): a student whose CGPA is below 1.00 sees *Academic probation* with what to do.
8. **Final year** (G-04b): a 400L student who has met the requirements sees *You have met the requirements. The Registry will confirm
   your graduation and class of degree*; with a carry-over left, *Not yet: something is still outstanding*.

## 7. The portal (RS-16 … RS-16d) · Dr Afolabi or Mr Adewale

1. **Results → Portal sync**: cards Records sent, Accepted, Rejected, Held back; a row per batch (publication, change, released hold) with
   its result. The test portal rejects a matric number not in the form `AA/AAA/00/0000`; give one test student such a matric number in
   Students before publishing (or ask the project owner).
2. Open the batch → **Rejected (1)** → the reason *Matric number … is not on the university portal. Correct it in Students, then retry.* →
   **Details**: what was sent, every attempt, the fix. **Download portal file (CSV)** has one line per student and course.
3. Correct the matric number in **Students**, then **Sync again** → *All n records accepted*. **Sync again** once more → *Nothing to send ·
   all n accepted*.
4. Optional: `PUT /api/v1/dev/results/portal {"unknownCourses":["MTH 211"]}` before publishing → *Course MTH 211 is not on the portal …
   Ask the ICT unit to add it, then retry.* (RS-16d).

## 8. A change after publishing (RS-07 … RS-11d, RS-17c, E-34)

1. Dr Lawal: **Results** → CSC 203 → *Published · the sheet is locked*; **Request a change** on Adeola's row → *What to change* Exam, new
   score **42** (*Total 55 C → 63 B*), reason *Question 3 was re-marked: 8 marks were not added.*, evidence *Script page 4 re-marked*,
   optional PDF or photo (over 5 MB → refused) → **Send to the HOD** → *Sent to the HOD · Adeola Okafor CSC 203 55 C → 63 B*. A second
   request for her while this one is open → *… already has a change waiting …*. **Change requests** lists it *Waiting for the HOD*.
2. Prof. Adeyemi: the inbox shows *1 score change waiting for you* → **Change requests** → **Approve** → *Approved · sent to the ODeL
   director to sign off*.
3. Dr Afolabi: **Change requests** → **Sign off** → **Sign off and apply** → *Applied · Adeola Okafor's GPA 3.28 → 3.44, CGPA 3.50 → 3.56
   …* (your numbers may differ with your data). Dr Lawal is told.
4. Adeola: **Results** shows *Result corrected* (E-34), CSC 203 with *Corrected <date>*, the new GPA and CGPA, *Why a result was changed*
   (reason and the steps: lecturer, HOD, ODeL director, your results updated) and an **amended statement** with a new code. Her old code
   on /verify-results now says *This statement was replaced by an amended one on …*. A new portal batch (Score change) appears.
5. **Decline** (RS-11c / RS-11d): another request declined by the HOD (or by the director) with a reason → *Declined · … is told why*;
   the lecturer sees the reason on her request.
6. Mr Adewale: **Senate approvals** → **Changes for Senate to note (1)** → minute **SEN/2027/07/03** → **Record that Senate noted it** →
   *1 change noted by Senate*; the request reads *Applied · noted by Senate*.

## 9. Returns from higher steps and Senate not approving (RS-12b, RS-13b, RS-17b)

1. With a sheet at the faculty board: Prof. Aisha Lawal → **Summary** → **Return a department…** → comment → it goes back **to the
   lecturer** (*Returned by the faculty board*); when she resubmits it starts again at the HOD.
2. Same for Dr Afolabi from the inbox (**Return…** on a faculty).
3. Mr Adewale: **Not approved** → **Some of them** → tick one sheet → minute reference, *What Senate asked for* (required) → **Record and
   return to the lecturers** → *Recorded · 1 course sheet returned to the lecturers with Senate's comment*. The lecturer sees *Senate: …*.

## 10. Audit trail (RS-14) and other roles

1. Dr Afolabi: **Results → Audit trail**: every action newest first with who, when, what and old → new values (a typed score shows *ca 21
   → ca 24*). Filters Course, Person, Action, From, To apply at once; 25 a page.
2. Management (read only): sees the sheets, summary, publication, sync and audit, but every button that changes something answers *You can
   view this but not change it.*
3. A lecturer opening another lecturer's sheet by address → *You do not lecture CSC 203 this session. Ask the ODeL office to name you on
   Staffing.*
4. **Academic setup → Grading rules**: change the weights to 40 / 60 for this session → *Scores are already entered for 2026/2027 under 30%
   CA / 70% exam. Change the weights from the next session …*.

## 11. Phones, tablets and keyboard

- Staff pages at 390×844 and 768×1024: tables become cards, the score sheet's rows become cards with their boxes, dialogs fit the window
  with the buttons visible, the broadsheet scrolls sideways inside its box (the page does not).
- Student pages at 390×844: the tabs *This semester · CGPA history · Progress* sit under the title; course rows are cards.
- Keyboard: every form works with Tab and Enter; a score box saves on Enter or when you leave it.

## Known differences from the design

See `docs/routes.md` (B6 rows): no SMS; no fee holds (owner decision); every return goes to the lecturer; holds are per student and
semester (no single-course hold for G-01c); no "Request a transcript" (D10).

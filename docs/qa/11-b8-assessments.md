# QA script · B8 Assessments (dev)

## Purpose

This script tests **phase B8**: coursework from setting to score. **Dr Funmi Bello** (lecturer, CSC 201) keeps a question bank,
builds a quiz with the four kinds of question and an assignment with a rubric, and publishes them. **Adeola Okafor**
(WU/ODL/24/0153) takes the quiz on her phone: the timer is the server's, every answer saves as she gives it, a dropped connection
or a second tab resumes the same attempt, and time running out submits what was saved. She uploads her assignment, gets a receipt,
and asks for more time on another one. Each upload is checked for similarity with the other work of the course. **Mr Dele Ojo**
(facilitator, Akure) marks his group with the rubric; short quiz answers are marked by hand. Dr Bello clears or holds similar work,
releases marks, decides requests for more time, sets the weighting and sends the gradebook to the **B6 score sheet**, where the
coursework shows as **From assessments** and is not retyped. **Prof. Kehinde Adeyemi** (HOD), the ODeL director and **Prof. Bayo
Adebayo** (management) read and change nothing. It covers:

- **the lecturer** (AB-01 … AB-07b): course assessments with the row menu, the question bank, the quiz builder (four kinds, time and
  attempt limits, dates, when results show), the bank picker and reorder, publish and *Cannot publish yet*, the assignment builder
  (brief, PDF, due date, late window and penalty, file types and size, rubric, who marks each group), close early, duplicate, delete
  a draft, quiz results by student and by question, another attempt for one student, weighting;
- **marking** (MK-00 … MK-08): the marking list, marking by centre, submissions with filters, the marking screen (rubric levels,
  comments, the file, late penalty), the originality report and the on-hold list, release (preview, then confirm), changing a mark
  after release (reason, logged, student told), requests for more time, short answers and *Finish marking*, the gradebook (search,
  centre, tags, Excel) and sending it to the score sheet;
- **the student** (AS-00 … AS-17b, E-35 … E-48): the list by due date, the quiz intro, the player (timer, autosave, resume, another
  tab, time up) at 390×844, the result when allowed, the brief, upload with progress and size limit, the receipt and a resubmission,
  late and closed, asking for more time, feedback, my coursework;
- **the B6 score sheet**: *From assessments*, typing refused until the source changes;
- **messages**: email and the in-app bell only (no SMS, no push).

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff/assessments (menu **Assessments**; facilitators also **Coursework marking**)
- Students: https://wesley.odel-dev.oyeksglobal.com/assessments (Adeola, on a phone)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract: `docs/api-b8-assessments.md` in odel-backend · Figma: page **D8 Assessments** in 03 Staff Web and 02 Student Web ·
  routes: `docs/routes.md` (B8 rows)
- Dev-only controls (Swagger, *assessment* group): move an assessment's times (`POST /api/v1/dev/assessments/{id}/shift`
  `{"minutes":-120}`), move an attempt's start and end back (`POST /api/v1/dev/assessments/attempts/{attemptId}/shift`
  `{"minutes":-30}`), run the timer and originality jobs now (`POST /api/v1/dev/assessments/jobs/run`). Ask the project owner before
  using them on the shared Wesley data.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).

**Who is who.**

| Person | Role on Wesley | Does |
|---|---|---|
| Dr Funmi Bello | Lecturer · CSC 201 | bank, quizzes, assignments, publish, results, release, originality, more time, weighting, gradebook |
| Mr Dele Ojo | Facilitator · CSC 201 at Akure | marks the Akure group's assignments and short answers |
| Prof. Kehinde Adeyemi | HOD · Computer Science | reads everything of the department; changes nothing |
| Dr Ronke Afolabi | ODeL director | reads every course; changes nothing |
| Prof. Bayo Adebayo | Management | reads every course; changes nothing |
| Dr Musa Lawal | Lecturer · CSC 203 (not CSC 201) | is refused CSC 201 |
| Adeola Okafor (WU/ODL/24/0153) | Student, Akure, registered for CSC 201 | takes the quiz, uploads, asks for more time |
| A second student at Akure (for example Tunde Ajayi) | Student, registered for CSC 201 | uploads work very like Adeola's (similarity) |
| A student of another course | Student, **not** registered for CSC 201 | is refused CSC 201's assessments |

## 0. Setup (ODeL admin)

1. **Academic setup → Staffing**: Dr Bello lectures CSC 201 this session; Mr Ojo is the facilitator for **Akure**. Leave one centre
   with CSC 201 students and no facilitator (to see *No facilitator for …*).
2. Adeola and the second student are registered for CSC 201 this semester; the CSC 201 grading rules give coursework 30 of 100.
3. The CSC 201 score sheet (B6) is still a draft.

## 1. Course assessments and the bank (AB-01, AB-03b … AB-03i) · Dr Bello

1. **Assessments** lists your courses with *n assessments · n to mark · n on hold*. Open **CSC 201**: *CSC 201 · Assessments*, the
   semester, *coursework is 30 of 100*, tabs **Assessments · Question bank · Weighting · Gradebook · On hold**.
2. A new course shows *No assessments yet* with *You can reuse questions from your question bank*.
3. **Question bank**: search as you type, **Kind** filter, 25 a page. Empty: *No questions in the bank yet*.
4. **New question** for each kind: multiple choice (2–6 options, tick the right one), true or false, fill in the blank (accepted
   answers one per line; capital letters and spaces do not matter), short answer (model answer for the marker). Marks 0.5–20 in halves.
   Missing text, no right option, no accepted answer or marks of 25 → the field says what to fix. Save → *Question added to the bank*.
5. **Edit** and **Remove** work; a removed question stays in the quizzes that use it.

## 2. A quiz (AB-02 … AB-04b, AB-01d)

1. **New assessment → Quiz**, title *Quiz 3 · Recursion*, opens and closes (Lagos time) → *Create draft* opens the builder.
2. **Publish** with no questions → *Cannot publish yet · Add at least one question.*
3. **Add from question bank**: search, tick three → *3 selected · 3 marks* → **Add 3 questions**. **New question** adds one to the
   bank and the quiz. Move a question up and down (*Question moved to number 1*), **Remove** (*The quiz drops to n questions and n
   marks. It stays in the question bank.*).
4. Settings: time limit 20 (empty = none), attempts 2, *Results show: As soon as she submits / After the quiz closes*. **Save draft**.
5. A multiple-choice question with no right answer (edit it in the bank) → Publish → *Question 2 has no right answer marked* with
   **Open question 2**, which opens its edit with *No right answer marked*. Fix it.
6. **Publish** → the confirm lists opens, closes, questions, marks, minutes and attempts; *Students registered for CSC 201 are told by
   email and in the app when it opens.* → *Published · opens …*. Students get the email and a bell item when it opens.
7. Once a student has started: the time limit and attempts are greyed out; changing a question's text → *Quiz 3 has started: students
   have answered this question …*; changing only its right answer is allowed and re-marks every submitted attempt.
8. Row menu (**More** on AB-01): Edit settings, Results, Duplicate (*a copy, saved as a draft*), Close early (confirm), Delete draft
   (confirm; only drafts).

## 3. An assignment (AB-05 … AB-05c)

1. **New assessment → Assignment**, title, opens, due. In the builder: the brief text, **Attach a PDF** (shows *Uploading n%*, then
   the file; a 25 MB file or a DOCX → *The brief is larger than 20 MB …* / *Upload the brief as a PDF.*), *After the due time: Accept
   late work* with the penalty % and *Late work accepted until* (empty: 7 days), the largest file (1–50 MB), file types, *Marking due*.
2. **Rubric**: Add criterion, levels with marks; *Rubric adds up to 10 ✓*. **Who marks each group**: each centre, its facilitator and
   students; a centre with none → *No facilitator for …*.
3. **Publish** → the confirm with students, groups, facilitators told, marking due and the no-facilitator warning → *Published*.

## 4. Adeola takes the quiz (AS-01 … AS-07b, E-35 … E-39) · phone, 390×844

1. **Assessments**: chips *All n · To do n · Done n*, sorted by due date; each row shows the course, *Closes/Due …* and her status.
2. Open the quiz: *20 minutes once you start*, *0 of 2 attempts used*, *Closes …* → **Start attempt 1 of 2**.
3. The player fills the screen: the timer at the top, the question, the choices (big targets), **Previous**, **Flag for review**,
   **Next question**, the numbered questions (answered filled, flagged amber). Each answer shows *Saving… → Saved*.
4. **Drop the connection** (airplane mode) and answer → *Not saved yet: no connection*. Connection back → *Saved* (nothing lost).
5. Close the tab and open the quiz again → **Resume your attempt** → *Welcome back · n answers are saved*; the timer kept running.
6. **Second tab or another device**: open the quiz there while the first is open → the first tab's next answer shows *This quiz is
   open somewhere else … Carry on there, or press Resume here.* **Resume here** moves it back; nothing is lost.
7. Change the phone's clock: the timer does not change (it is the server's).
8. **Submit quiz** → *n questions are not answered …* → **Submit** → the result: *n of n* when results show after submitting, each
   question with her answer and the right one, *n short answers are being marked*. With *After the quiz closes* → *Your result shows
   after the quiz closes*.
9. **Attempt 2** and let the time run out (or ask the owner to move the attempt back 30 minutes) → *Time is up. Your saved answers were
   submitted.* The intro then reads *You have used both attempts.*
10. A quiz that closed before she started → *This quiz closed on … before you attempted it. You can ask Dr … to reopen it.*

## 5. Adeola hands in the assignment (AS-08 … AS-16, E-40 … E-46)

1. Open the assignment: due date, the late rule, the brief and the PDF (opens in a new tab), *How it is marked* (the rubric lines).
2. Choose a 14 MB PDF → *Your file is 14 MB; the limit is 10 MB. Save it smaller (for example as PDF) and try again.* (nothing is
   sent). A `.exe` or a photo where only PDF, DOCX or TXT are allowed → *Upload a PDF, DOCX or TXT file.*
3. A PDF → **Submit my work** → *Uploading n%* → *Submitted · receipt A1-…* with the file, size, time; the receipt is emailed.
4. Before the due time, **Submit the new file** → *version 2*.
5. Late (ask the owner to move the due time back): *The due time has passed · Late work is still accepted, marked late, with 10% of the
   marks taken off.* After the late window, or with *Take nothing after the due time* → *Closed · not submitted* with the reason.
6. **Ask for more time** (within 7 days after the due date): reason and date → *You asked for more time · Waiting for your lecturer*.
   Asking again → *You have already asked …*. More than 7 days after → *You could ask for more time until …*.
7. After Dr Bello approves: *More time given · new due time …* and she can hand in again; declined → *Your request for more time was
   declined*.
8. After release: **Your mark** *n of 10*, the late line (*8 − 1 for handing in late = 7*), each rubric line with its level and
   comment, and the feedback. **My coursework marks**: per course, each assessment's mark → what it counts, the total of 30, *Sent to
   your results* once the gradebook is sent.

## 6. Marking (MK-00 … MK-02b, MK-05) · Mr Ojo

1. **Coursework marking**: one row per assignment and group (*Akure Study Centre · n submitted · n marked · n late · marking due …*,
   *n to mark*) → **Continue marking**. Nothing left → *Nothing to mark*.
2. Submissions (his group only): chips *All · Not marked · Marked · Late · Flagged · Released · Not submitted*, live search; rows show
   *Late*, *More time to …*, *n% similar*, *On hold · lecturer review*.
3. Open one: **The work** (the file opens in a new tab; the link lasts 10 minutes), version, receipt; **Rubric**: one level per line
   (a line left out → the save button stays off), a comment per line, overall feedback, the total (*8 − 1 late = 7 of 10* for late
   work). **Save mark** → *Marked · n of 10*.
4. A student of another centre (by address or Swagger) → *Bola Ojo is in the Lagos group. Only its facilitator or the lecturer marks it.*
5. **Short answers** of the quiz (his students only): the question and model answer, each answer, marks (halves, up to the question's
   marks) and feedback.

## 7. Originality, release, more time (MK-01c, MK-03, MK-03b, MK-04, MK-04b, MK-08) · Dr Bello

1. AB-01 shows *2 submissions on hold for originality · Review* → **On hold**: each with its similarity and top source. Open one:
   *41% similar · flagged (30% or more)*, sources with their %, the matching passages. Images or scans → *We could not read text in
   this file; check it by eye.* The student never sees this report.
2. **Clear and release with the others** or **Keep on hold** (with a note).
3. **By centre** (MK-08): every group with facilitator, submitted, marked, average, on hold, late, marking due and *Behind*; a group
   opens its submissions.
4. **Release marks** → *Release n marks? n students see their mark … n on hold for originality wait … n not marked yet* → **Release
   and tell students** → *Marks released · n students told*. Releasing again sends only what was marked or cleared since.
5. Change a released mark → *Give a reason for the change* → with a reason → *Mark changed to n · … is told*; the audit log shows
   `ASSESSMENT_REMARKED` with old and new marks.
6. **More time**: the rule line; **Decide** → approve the date asked for, approve another date (more than 7 days from today → *Choose a
   date up to …*), or decline, with a note → the student is told. **Give more time** to a student without a request.
7. Quiz **Results**: *By student* (centre filter, status filter, Export, *Give another attempt* with a reason and her own closing time
   → *Attempt given · … has been told*) and *By question* (% right, most chosen wrong answer, *Edit answer key*).
8. **Short answers → Finish marking and tell students** while some are left → *n short answers are still to mark.*; when all are
   marked → *All short answers marked · n students told their scores*.

## 8. Weighting, gradebook and the score sheet (AB-06, AB-06b, MK-06 … MK-07, RS-02)

1. **Weighting**: each published assessment's *Counts for (of 30)* with a live total. Make it 35 → *The weights add up to 35, but
   coursework is out of 30. Lower one of them by 5.* with the field outlined. Back to 30 → *Weighting saved*.
2. **Gradebook**: search, centre, 25 a page; each cell *mark → counts* with tags *Not submitted · Not attempted · Late · More time · Not
   marked yet · On hold*; CA out of 30. **Excel** downloads `csc201-gradebook.xlsx`.
3. **Send to the score sheet** → confirm → *Sent to the CSC 201 score sheet · n students*. The banner reads *Sent to the score sheet …*.
   Change a mark → the row shows *Changed since sending* and the button **Send 1 change**.
4. **Results → CSC 201 score sheet**: *CA from assessments* and the banner *Coursework from assessments*; no **Upload coursework**;
   the CA column is read-only. Typing CA by Swagger → *Coursework on CSC 201 comes from Assessments …*. **Type or upload coursework
   here instead → Yes** → typing and uploading work again; sending the gradebook again switches it back.
5. Weights that do not add up → **Send** refused with what to fix. A submitted score sheet → *The CSC 201 score sheet is already
   submitted. Ask for a change on the score sheet.*

## 9. Read-only roles and refusals

1. **Prof. Adeyemi (HOD)**: **Assessments** shows the department's courses with *View only*; every page reads; no New assessment,
   Publish, Release, Send or marking buttons. A write by Swagger → *You can view assessments but not change them.*
2. **Dr Afolabi (director)** and **Prof. Adebayo (management)**: the same, for every course.
3. **Dr Lawal** opening CSC 201 → *You do not teach CSC 201 this session. Ask the ODeL office to name you on Staffing.*
4. The student of another course opening CSC 201's quiz by address → *You are not registered for CSC 201 this semester.*
5. Another university's assessment id → *We could not find that*.

## 10. Phones, tablets and keyboard

- The player at 390×844: the timer stays at the top, choices are big, the numbered grid sits under the question, **Save and close** is
  at the bottom; nothing scrolls sideways.
- Staff tables at 390×844 become cards (assessments, submissions); dialogs and side panels fit the window.
- Keyboard: Tab reaches every choice and the question numbers; Enter sends forms.

## Known differences from the design

See `docs/routes.md` (B8 rows): email and the in-app bell only (no SMS, no push); web only. Not built because the API does not have
them yet: student mark queries (AS-18, MK-02d), *Ask for a new file* (MK-02c, E-44b), misconduct referral to the HOD (MK-03c/d,
E-47b/c), pinned comments on the file, *Remind facilitators*, ZIP download of all files, a difficulty filter in the bank picker.

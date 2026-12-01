# QA script · B11 Close the semester, start the next (dev)

## Purpose

This script tests **phase B11**. **Dr Ronke Afolabi** (ODeL director) closes Wesley's **2026/2027 · 1st semester**: the checklist stops
her while one result sheet is unpublished and requests are waiting, she deals with them, previews what closing will do and closes it.
She opens the **2nd semester** (dates and registration window; the fee is shown, never typed), later closes it too, and starts
**2027/2028** with the next-session wizard: dates → copy review → promotion preview → confirm. She undoes the promotion within 24 hours
and applies it again. **Adeola Okafor** (WU/ODL/24/0153) sees her "Semester closed" card (GPA, CGPA, standing, STA 201 carried over,
the next registration date and fee) and reads last semester's courses as an archive. **Tunde Ajayi** (WU/ODL/24/0166) graduates: a
"Congratulations" card with his statement, and nothing more to register. **Mrs Bisi Ade** (coordinator) and the lecturers get a
read-only notice. **Prof. Bayo Adebayo** (management) reads every page and changes nothing. It covers:

- **Sessions & semesters**: each semester's chip (Open / Closed / Archived, or Not started in a draft) and "Closed … by …"; the active
  session's three steps (1st semester, 2nd semester, next session) with the one action allowed at each;
- **the close page**: the checklist (Must be done first, then Worth a look, then Done; counts, lists, Fix this / Open links), Check
  again, What closing will do (carry-overs, probation, graduating, classes cancelled, students told), the confirm that names the
  semester, the closed state and the already-closed state;
- **open the 2nd semester**: dates, registration window, the fee read-only, the confirm;
- **the next-session wizard**: dates (suggested one year on, fee read-only), copy review (needs attention with Fix), promotion preview
  (by programme and level, the exceptions paged with live search), confirm, then undo within 24 hours with a countdown;
- **staff notice**: the read-only banner for coordinators, lecturers and other staff;
- **the student**: Home card, the graduate's card and statement, registration states (semester closed, graduated, an earlier fee not
  paid with Pay), a closed semester's courses as an archive;
- **messages**: email and the in-app bell only.

## Links

- Staff: https://wesley.odel-dev.oyeksglobal.com/staff/academic-setup/sessions (the director and management have **Sessions &
  semesters** in the menu; the ODeL admin under **Academic setup**)
- Students: https://wesley.odel-dev.oyeksglobal.com (Adeola, Tunde, Chidinma)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract: `docs/api-b11-semester-close.md` in odel-backend · there is no Figma for B11 (designed in the ODeL look) · routes:
  `docs/routes.md` (B11 rows)
- Dev-only control (Swagger, *academic* group): move a promotion back in time to test the 24-hour limit
  (`POST /api/v1/dev/academic/promotions/{id}/backdate` `{"hours":25}`). Ask the project owner before using it on the shared Wesley data.

**Closing is for real.** A closed semester cannot be opened again and a started session cannot be un-started (only its promotion is
undone). Run this on a university the project owner sets aside for it, or agree a time with them on Wesley.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).

**Who is who.**

| Person | Role | Does |
|---|---|---|
| Dr Ronke Afolabi | ODeL director | closes, opens, starts, undoes |
| Mrs Ngozi Adebayo | ODeL admin | can do everything the director does (check once) |
| Prof. Bayo Adebayo | Management | reads every page; no buttons |
| Mrs Bisi Ade | Centre coordinator · Akure | sees the read-only notice |
| Dr Funmi Bello | Lecturer · CSC 201 | sees the read-only notice; cannot open the close page |
| Adeola Okafor (WU/ODL/24/0153) | Student, 200L, failed STA 201 | the semester card, carry-over, moves to 300L |
| Tunde Ajayi (WU/ODL/24/0166) | Student, final level, eligible to graduate | graduates |
| Chidinma Okeke (WU/ODL/24/0201) | Student with an earlier semester's fee not paid (a reversed payment) | is asked to pay first |

## 0. Setup

1. 2026/2027 is the **active** session with both semesters' dates. Adeola, Tunde and Chidinma registered and paid for the 1st semester
   (Chidinma's payment for an earlier semester is reversed by the project owner).
2. Leave one result sheet (for example STA 201) **not published** and one late registration request **waiting**, so the checklist blocks.

## 1. Sessions & semesters · Dr Afolabi

1. Menu **Sessions & semesters**: the card **2026/2027 · this session** shows three steps. 1st semester *Open* with **Close semester**;
   2nd semester *Open*, "Opens after the 1st semester closes." and no button; Next session "Starts after the 2nd semester closes.".
2. The table shows each semester with its chip; 2025/2026's semesters read *Archived*; an archived session has no **Edit**.

## 2. Close the 1st semester

1. **Close semester** → *Close 2026/2027 · 1st semester*: three cards (Must be done, Worth a look, Done).
2. **Checklist**: *Must be done before closing* comes first: *Results published* (count 1, **Show the list** → STA 201 · "With the
   lecturer") and *Pending approvals*. Each has **Fix this**, which opens the right page (Results → Publish; Registration → Requests).
3. *Worth a look*: Incomplete grades (with the student), Registered but not paid (a count only, never names or the fee split), Classes
   after the close (**Open** → Live classes). *Done* at the bottom.
4. **What closing will do**: Carry-overs, On probation, Eligible to graduate, Classes cancelled, Students told, and the sentences
   (registrations frozen, courses archived …). While something blocks it says *If it closed today*.
5. **Close the semester** is greyed with "Finish the 2 items under Must be done first, then press Check again."
6. Publish the sheet and decide the request (Results, Registration), come back, **Check again**: *Must be done* is gone, the button
   is live.
7. **Close 2026/2027 · 1st semester** → the dialog names the semester. Press **Close the semester** without ticking → *Tick the box to
   confirm, then close the semester.* Tick *I understand that closing cannot be undone* → close.
8. The page reads *2026/2027 · 1st semester is closed*, **What the close did** (past tense) and **Next step · Open the 2nd semester**.
9. Reload the page (or try closing again in Swagger): *This semester is already closed* · "… was already closed on … by Dr Ronke
   Afolabi." Nothing changes.
10. Emails and bell: students get *semester.closed*, staff *semester.closed_staff*. A tutorial after today at Akure is cancelled and
    its students told.

## 3. Open the 2nd semester

1. **Open the 2nd semester** → dates, **Registration window**, **Fee** shows *₦15,000 per student* with "Same as the 1st semester …".
   There is no box to type a fee.
2. Starts before the 1st semester ended → *The second semester must start after the first one ends (…)* on the field. Registration
   closing after the semester ends → *Registration must close before the second semester ends (…)*.
3. Correct dates → **Open 2026/2027 · 2nd semester** → the dialog says when registration opens and closes and that students are told
   with the fee → **Open the semester** → *2026/2027 · 2nd semester is open*.
4. Back on Sessions & semesters: the 1st semester reads *Closed · Closed … by Dr Ronke Afolabi*; the 2nd offers **Change dates** and
   **Close semester**.

## 4. What students and staff see

1. **Adeola** (Home, phone 390×844 too): *2026/2027 · 1st semester is closed*: GPA, CGPA, *Good standing*, Carry-overs *STA 201*,
   "Registration for 2026/2027 · 2nd semester opens … · platform fee ₦15,000. Your carry-over is ticked and locked on your list in the semester the course runs again."
2. STA 201 is a 1st-semester course, so it is not on her 2nd-semester list; in the next session's 1st semester **Registration** it is ticked and locked.
3. **My courses**: the **Semester** picker lists *2026/2027 · 1st semester · archived*. Pick it: *Archived* badge, "Its courses are kept
   as a read-only archive", grey course headers; the courses open and play.
4. **Mrs Ade** and **Dr Bello**: a banner *2026/2027 · 1st semester is closed · read-only* on every page; the cross hides it (it comes
   back for the next close). Dr Bello opening the close page's address → no access.

## 5. Close the 2nd semester

As in section 2 (the 2nd semester's own checklist; the 1st must already be closed). The next step reads **Start the next session**.

## 6. Start the next session

1. Try the wizard **before** the 2nd semester closes (address `…/sessions/next`): *The next session cannot start yet* · "Close the 2nd
   semester of 2026/2027 before starting the next session." with a link to its close.
2. After it closes: **Start the next session** → step 1 **Dates**: name *2027/2028* and dates one year on, the fee read-only. Clear
   *Registration opens* → *Enter the date registration opens.* Fill it → **Save draft and continue**.
3. Step 2 **Copy review**: Courses carried over, Staff places copied, Needs attention (does not stop the start). *CSC 301 · No
   lecturer*, a centre with *No coordinator*: **Fix** opens Staffing for 2027/2028 (the header names it); assign a lecturer and come back.
   Courses by level, Staffing copied (with what was not copied and why), grading and roles lines.
4. Step 3 **Promotion preview**: Students, Move up a level, Stay at their level, Graduate; the table by programme and level (→ 300L);
   **Exceptions** with graduates first. Type *Kemi* in the search: the list narrows as you type; a name that does not exist → *No student
   matches …*. Page through with Next / Previous.
5. Step 4 **Confirm**: what happens in plain sentences. **Start 2027/2028** without the tick → *Tick the box …*. Tick → the dialog
   *Start 2027/2028?* → **Start the session**.
6. *2027/2028 has started* · "You can undo until … · 23 h 59 min left". Sessions & semesters shows 2027/2028 *Active*, 2026/2027
   *Archived* and a banner with **Review or undo the promotion**.
7. **Undo the promotion** → dialog → the promotion preview opens with *The promotion was undone*; Adeola is 200L again. Continue to
   confirm → started again.
8. After 24 hours (or the dev backdate): *The 24 hours to undo ended …*, no Undo button; Swagger answers *A promotion can only be undone
   within 24 hours …*.
9. Emails and bell: *session.started* ("You are now in 300L.") and *session.graduated*.

## 7. Students after the start

1. **Adeola**: 300L on Home; registers for 2027/2028's 1st semester.
2. **Tunde**: Home shows **Congratulations!** with his programme and final CGPA, **Download my statement (PDF)** and **See my progress**;
   no fee card. **Registration** → *You have graduated* with **See my results**.
3. **Chidinma** (earlier fee not paid): **Registration** → *Pay your earlier semester's fee first* with the ₦ amount and the semester,
   **Pay the earlier fee** → Payments.
4. While both semesters of the active session are closed and the next has not started, **Registration** reads *… 2nd semester is
   closed* (registrations can no longer change).

## 8. Management · Prof. Adebayo

1. **Sessions & semesters**: *You can view this page but not change it*; the steps show **View the checklist** / **View dates**; no New
   session, Edit, Close, Open or Start.
2. The close page shows the checklist and What closing will do, without section 3. The wizard steps read, with no Save or Start.
3. Any change by address or Swagger → *Management can view this but not change it.*

## 9. Phones, tablets and keyboard

- 390×844 and 768×1024: the three steps stack, checklist rows put **Fix this** under the text, tables become cards, dialogs fit the
  window, the wizard shows "Step 2 of 4 · Copy review".
- Keyboard: Tab reaches each Fix link, the list toggles and the confirm box; Esc closes a dialog.

## Known differences

No Figma for B11 (designed in the ODeL look); the fee is never typed (it comes from the university's fee settings); email and bell only;
management has no buttons. See `docs/routes.md` (B11 rows) for what the API does not give yet.

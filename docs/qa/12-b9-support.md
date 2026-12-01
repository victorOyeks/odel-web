# QA script · B9 Support and community (dev)

## Purpose

This script tests **phase B9**: nobody gets stuck alone. **Adeola Okafor** (WU/ODL/24/0153, Akure) searches the help centre, does not
find her answer and raises a ticket with a screenshot. It reaches **Mrs Bisi Ade** (coordinator, Akure Study Centre), who adds a
staff-only note, asks Adeola a question (the 48-hour clock pauses) and moves it up to the ODeL office. **Mrs Ngozi Adebayo** (ODeL
admin) assigns it, corrects its category and moves it up to the platform team, who mark it fixed on the provider console. Adeola
confirms it is fixed and rates the help, then reopens it. In the **CSC 201 forum** Adeola asks a question, **Dr Funmi Bello**
(lecturer) replies, a student reports **Musa Ali**'s post with assignment answers and **Mr Dele Ojo** (CSC 201 facilitator at Akure)
hides it. Mr Ojo messages his inactive students in one click. Mrs Adebayo writes a help article for a search nobody found and edits a
message template with a preview. Adeola turns off forum reply emails. **Prof. Bayo Adebayo** (management) reads and changes nothing.
It covers:

- **help centre** (H-01 … H-03, E-49, SH-01): live search, articles, "Was this helpful?", no answer → raise a ticket;
- **tickets for the person who raised them** (H-04 … H-08b, E-50 … E-53, SH-02, SH-03): raise with attachments, ticket sent, the
  conversation and its clock, answer a question, "Is it fixed?" with a rating, reopen within 7 days, too late after 7 days;
- **staff queues and tickets** (TQ-01 … TQ-07): chips and counts per level, live search, reply, staff-only note, ask a question,
  move up, send back, mark fixed, assign, change the category, a ticket that moved up (note only), management read only;
- **platform team** on the provider console (TQ-05, TQ-06, TQ-06b, TQ-06c) and platform-wide help articles;
- **help-article manager** (FQ-01, FQ-02, FQ-02b) and **Searches with no answer**;
- **course forums** (F-01 … F-04, E-54, E-55, FM-00 … FM-04): the Forum tab on a course, threads, new question, reply, follow,
  report, the rules thread (locked), moderation (hide, restore, dismiss, warn, pin, lock), forum conduct;
- **facilitator groups** (FG-01 … FG-04): groups, all and inactive students, message the inactive / the group / ticked students,
  delivery, sent messages;
- **notification settings** (N-01) and **message templates** (NT-01, NT-02): email and bell only.

## Links

- Students: https://wesley.odel-dev.oyeksglobal.com/help, `/forum`, `/settings` (Adeola, on a phone and a laptop)
- Staff: https://wesley.odel-dev.oyeksglobal.com/staff/support/tickets, `/staff/support/articles`, `/staff/forum`, `/staff/groups`,
  `/staff/templates`, `/staff/help`, `/staff/settings`
- Provider console: https://odel-console-dev.oyeksglobal.com/support/tickets and `/support/articles`
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract: `docs/api-b9-support.md` in odel-backend · Figma: page **D9** in 03 Staff Web and 02 Student Web · routes:
  `docs/routes.md` (B9 rows)
- Dev-only controls (Swagger, *support* group): move a ticket's clock back (`POST /api/v1/dev/support/tickets/{id}/age`
  `{"hours":47}`), run the clock job now (`POST /api/v1/dev/support/sla/run`), move a closed ticket's closing time back
  (`POST /api/v1/dev/support/tickets/{id}/closed-days-ago` `{"days":8}`). Ask the project owner before using them on shared data.

**Dev conventions.** Use the shared dev password and the dev two-step code from the project owner (never written in this repository).

**Who is who.** Every role is a real account on Wesley; create or invite the missing ones in section 0.

| Person | Role on Wesley | Does |
|---|---|---|
| Adeola Okafor (WU/ODL/24/0153) | Student, Akure, registered for CSC 201 | searches, raises and follows a ticket, the forum, settings |
| Musa Ali (WU/ODL/24/0217) | Student, Akure, registered for CSC 201 | posts the answers that are reported |
| Funke Ade (WU/ODL/24/0071) | Student, Akure, registered for CSC 201 | reports Musa's post |
| Mrs Bisi Ade | Centre coordinator · Akure Study Centre | the centre's queue |
| Mrs Ngozi Adebayo | ODeL admin | the ODeL office queue, help articles, templates, forum conduct |
| Platform team (Chuka Obi) | Provider console | the platform queue, platform-wide articles |
| Dr Funmi Bello | Lecturer · CSC 201 | replies and moderates in the CSC 201 forum |
| Mr Dele Ojo | Facilitator · CSC 201 at Akure | his group, moderation |
| Dr Ronke Afolabi | ODeL director | reads everything |
| Prof. Bayo Adebayo | Management | reads everything, changes nothing |

## 0. Setup (ODeL admin)

1. **People & roles**: each staff member above exists with the role and scope in the table.
2. **Academic setup → Staffing**: Akure's coordinator is Mrs Ade; CSC 201 has Dr Bello as lecturer and Mr Ojo as Akure's facilitator.
3. Adeola, Musa and Funke are students at Akure and registered for CSC 201 this semester.
4. "Inactive" (no activity in 14 days) is worked out every night; if the group shows *Activity is being worked out*, ask the project
   owner to run the reporting refresh once.

## 1. Help centre (H-01 … H-03, E-49) · Adeola on a phone

1. Open **Help**. The search box, the articles and **My tickets** (with **Raise a ticket** and **See all tickets**) show.
2. Type `video` slowly: the results change as you type (no button). Open **Videos will not play**: the steps, *Updated …*, **Was this
   helpful? Yes / No** → *Thanks for telling us.* Press **No** → it changes the vote.
3. Back. Type `scholarship grant` → *No answer for “scholarship grant”* with **Raise a ticket**. Press Enter (or tap outside the box):
   this one search is counted for the editors (section 7), not every letter typed.
4. A search with one letter does nothing; clearing the box shows the articles again.

## 2. Raise a ticket (H-04, H-05, E-50, SH-02)

1. From the no-answer card, **Raise a ticket**: the subject is filled with your words. The line above says your coordinator at Akure
   answers first.
2. **What is it about?** (our own dropdown, nine categories), **Which course? (optional)** (your registered courses), **Subject**,
   **What happened?**, **Attach a file**.
3. Attach a PDF, JPG or PNG under 5 MB → it shows with a remove button. A fourth file → *You can attach 3 files at most.* A 6 MB file →
   *… Files can be 5 MB at most.* A `.docx` → *… is not a PDF, JPG or PNG.*
4. Send with an empty subject or a 3-letter message → each field says what is missing.
5. Send properly → **Ticket sent**: *Ticket TK-… sent to Mrs Bisi Ade at Akure Study Centre*, who has it, *48 h left*. Adeola gets the
   *ticket received* email and a bell item; Mrs Ade gets *new ticket*.
6. **Staff** (any role): `/staff/help` → **Raise a ticket**: the line says the ODeL office answers first (an ODeL admin's goes to the
   platform team). It shows in **My tickets** on `/staff/help/tickets`.

## 3. The centre's queue and ticket (TQ-01, TQ-02) · Mrs Ade

1. **Support tickets**: *Support tickets · your centre*. Cards **Open**, **Past 48 hours**, **Waiting for the person**, **Assigned to
   me** (each opens the list with that filter). Chips *Active, Open, Waiting for the person, Fixed, to confirm, Closed* with counts,
   and **Past 48 hours**, **Mine**. The search finds a number, subject or name as you type; **About** filters by category. Oldest clock
   first; the clock column says *41 h left*, *Overdue 1 h* (red) or *Paused*.
2. Open Adeola's ticket: her message and the screenshot (opens in a new tab). Choose **Staff-only note** → add one → it shows on a
   yellow card *Staff-only note · the person who raised it does not see this*.
3. **Ask a question** → send → the status reads *Waiting for the student*, the clock *Paused · waiting for the student*; Adeola gets
   the question by email and bell (*Reply by …, or the ticket closes on its own*).
4. As Adeola: the ticket says **We need your answer**; the note is not there. Answer → the clock runs again (Mrs Ade's view: *Open*,
   *… h left*).
5. Mrs Ade: **Move up** → *Move up to the ODeL office* with *What you have tried* → *TK-… moved up to the ODeL office*. The page now
   says *This ticket is with the ODeL office now. You can still add what you know as a staff-only note.*: no Reply, Move up or Mark
   fixed, only the note (TQ-02c).
6. Another centre's ticket by address → *We could not find that*; `?centreId=` of another centre → *That is not one of your centres…*

## 4. The ODeL office (TQ-03, TQ-04) · Mrs Adebayo

1. **Support tickets** (ODeL office level by default; **Level**: Centres, Platform team, All levels; **Centre**; **About**).
2. Open the ticket: the note and the history (*Moved up to the ODeL office · Mrs Bisi Ade*).
3. **Category** → *The app is not working* → *Category changed …*; **Assigned to** → a colleague → the queue's *Assigned to* column
   and **Mine** chip follow.
4. **Send back** → *What they should do*, *Tell Adeola where the ticket is* → the coordinator's queue shows it *Sent back* with your note
   at the top (TQ-01d). Mrs Ade moves it up again.
5. **Move up** → *TK-… moved up to the platform team*.

## 5. The platform team (TQ-05, TQ-06, TQ-06b, TQ-06c) · provider console

1. **Platform tickets**: tickets from every university with a *University* column, the same chips and search.
2. Open the ticket: the whole conversation (with Adeola's answer), the clock, the history.
3. **Send back** → to the ODeL office with a note (try once, then move it up again from the ODeL office).
4. **Mark fixed** → *Your answer* (*Found it: …*) → *TK-… marked fixed · Adeola is asked to confirm*.

## 6. Is it fixed? (H-07, H-08, H-08b, E-52, E-53) · Adeola

1. The ticket shows *The platform team says it is fixed* with **Yes, it is fixed** and **Still not working**.
2. **Yes, it is fixed** → *How was the help?* (Very poor … Very good, optional comment) → *Ticket closed · thank you*; the banner shows
   your rating.
3. **Reopen** (within 7 days) → *What is still not working?* → *Reopened · TK-… is back with the platform team*, a new 48 hours.
4. A ticket closed more than 7 days ago (ask the owner to move one back with the dev control): no Reopen; the page says *It closed
   more than 7 days ago. Raise a new ticket and mention TK-…*
5. **My tickets**: two groups, *Open (n)* and *Closed (n)* (no chips).

## 7. Help articles (FQ-01, FQ-02, FQ-02b) · Mrs Adebayo

1. **Help articles → Searches with no answer**: *“scholarship grant”* with the number of searches and the last time. **Write an
   article** opens **New article** with the search words filled in.
2. Title, Article, Category, Shown to (Everyone / Students / Staff), Search words → **Publish** (buttons are off until the title and
   text are there) → *Article published*. **Save draft** keeps it as a draft.
3. **Articles** tab: status chips via **Status**, live search, *Helpful n yes · n no*. **Unpublish**, **Publish**, **Delete** (with a
   confirmation). Click a title to edit.
4. Adeola searches `scholarship grant` again → the new article. A *Staff* article is never shown to students.
5. Console: **Help articles** are platform-wide (every university sees them).

## 8. Course forums (F-01 … F-04, E-54, E-55) · Adeola

1. Open **My courses → CSC 201 → Forum** (or **Course forums** in the menu): pinned first (*Read first: how to ask a good question*,
   locked), then newest. Chips *All, Unanswered, Pinned, Mine*; the search works as you type.
2. Open the rules thread: no reply box, *This thread is locked*.
3. **Ask a question** (title, details, week) → the thread opens with *Posted · you follow this thread* and **Following**.
4. Open Musa's post → **Report** → *Thanks. A moderator will look at it.*; the post then says *You reported this post*. Your own posts
   have no Report.
5. A forum of a course you do not take (by address) → *This forum is for students registered for the course…*

## 9. Moderation (FM-00 … FM-04) · Dr Bello, Mr Ojo, Mrs Adebayo

1. Dr Bello: **Course forums → CSC 201**, open Adeola's question → **Reply as moderator** → Adeola gets the bell and email (*forum
   reply*) because she follows it. **Pin** / **Lock** on any thread.
2. Mr Ojo: **Reported posts** (*Waiting / Dealt with*): Musa's post with *n reports* and the reasons. **Hide** (reason) → *Post hidden ·
   Musa Ali is told why*. **Dismiss** keeps a post; **Warn the author** sends an email and bell.
3. As Adeola: the hidden thread is gone from the list and its address says *This thread is not available*.
4. **Restore** brings it back. Mrs Adebayo: **Forum conduct** lists hides and warnings of the last 30 days with *n times* this month.

## 10. Facilitator groups (FG-01 … FG-04) · Mr Ojo

1. **My groups**: *CSC 201 · Akure Study Centre*, students and inactive (14+ days), *Updated n min ago*.
2. Open it: **All students** and **Inactive** tabs, live search, tick boxes.
3. **Message the n inactive** → *To: n inactive students in CSC 201 · Akure Study Centre* → Send → *Message sent to n students · See
   delivery* (email status and bell per student). It also appears in Mrs Ade's centre messages.
4. **Message the group** (everyone) and **Message n selected** (ticked rows) work the same way.
5. A group with nobody inactive → *Nobody in CSC 201 · Ondo has been inactive for 14 days.* While activity is not worked out:
   *Activity is being worked out. Try again soon.* (message the whole group instead).
6. **Sent messages** lists each message with its group and count.

## 11. Message templates (NT-01, NT-02) · Mrs Adebayo

1. **Message templates**: every email and bell message, live search, **Area** filter, *Changed* or *Default*.
2. Open **Forum reply**: **Email** and **Bell** tabs, the placeholders (click to add).
3. Add `{{matric}}` → **Save** → *{{matric}} is not available in this message. Use one of: …* under the text.
4. Fix it → **Preview** → the message with Adeola's sample data → **Save** → the tab shows *Changed*.
5. **Reset to default** (confirm) → *Back to the default*.

## 12. Notification settings (N-01) · Adeola, then staff

1. **Settings**: one row per kind of message; *In the bell: Always on*; *By email* switches. Turn **Forum replies** off → *Forum reply
   emails are off*. A forum reply now shows in the bell but the email is recorded *Not sent: turned off in notification settings*.
2. **Payments** and **Sign-in and security** have no switch: *Always on · your receipts* / *keeps your account safe*.
3. Staff have the same page at `/staff/settings`. No SMS or WhatsApp anywhere.

## 13. The clock (48 hours) and the edge cases

1. A ticket nobody answers for 48 hours moves up on its own (*Moved up to the ODeL office after 48 hours*); everyone involved is told.
   On dev: move its clock back 47 hours, wait an hour or run the job.
2. A coordinator who answers within 48 hours keeps the ticket (no move up).
3. A student at a centre with no coordinator: *Ticket TK-… sent to the ODeL office. <centre> has no coordinator yet.*
4. Management and the director: every queue, ticket, forum, article and template reads; no write buttons; anything tried by address
   answers *You can view this but not change it.*
5. Another university's ticket, thread or article id → *We could not find that*.

## 14. Phones, tablets and keyboard

- Student pages at 390×844: the search box fills the width, the ticket's facts move under the conversation, dialogs are full screen.
- Staff queues at 768×1024: tables become cards; the ticket's side panel moves below.
- Keyboard: Tab reaches the reply choices, the buttons and the dropdowns; Enter sends a form; Esc closes a dialog.

## Known differences from the design

See `docs/routes.md` (B9 rows): email and bell only (no SMS, WhatsApp, quiet hours: N-02, N-02b, N-03, N-01d not built); counselling
(H-09, H-10, E-56) and the facilitator's message thread (H-11) are not in B9; ticket categories are a fixed list (FQ-03 not built);
linked tickets (TQ-06) not built; the article editor is one text box (no step list); the student's "My tickets" has two groups, no chips.

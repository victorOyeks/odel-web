# QA script · B4 Live classes (dev)

## Purpose

This script tests **phase B4**. Dr Funmi Bello (lecturer, CSC 201 Data Structures and Algorithms) connects her Google account and
schedules the weekly CSC 201 **Linked lists Q&A** (Thursday 6:00–7:00 pm, until the end of the semester); the platform creates the
Google Meet link and tells the students. Adeola Okafor (WU/ODL/24/0153, Akure) is reminded, joins 10 minutes before as
**"Adeola Okafor 24/0153"** and stays 45 minutes; attendance is matched from Meet, Dr Bello checks the names Meet could not place,
and the recording appears in the course week. Dr Bello moves the next class to Friday and cancels another; Adeola sees both at
once. It covers:

- the **lecturer's** Live classes list (LC-01 upcoming, LC-01b past, LC-01c class time), the Google Meet card (LC-02b), scheduling
  (LC-02) with the clash check (LC-02c) or a pasted Teams / Zoom link, the class page (LC-03) with its states (link failed LC-03b,
  moved LC-03c, cancelled LC-03d, live now LC-03e), edit (LC-02d), move (LC-04, LC-04c, LC-04d), cancel and put back on;
- **attendance** (LC-06): present at 30 minutes or more, late, names to check (LC-06b, LC-06e), corrections with a reason (LC-06c,
  LC-06d), the participant CSV upload (Teams, Zoom, Meet, a plain sheet), Export CSV, attendance by student (LC-07);
- **recordings** (LC-05 … LC-05f): waiting, being prepared, on week N, hidden, not recorded, not found after 24 hours, the copy failed,
  and a recording uploaded by hand for a pasted-link class;
- the **student's** Live classes (C-01 this week, C-01b all classes, C-05 recordings), the class page (C-02) with Join (on 10
  minutes before, a countdown), the name to join with (C-04), the meeting does not open (E-21), cancelled (E-17), moved (E-18),
  joining after the end (E-19), not recorded (E-20), and Home (C-07: live now, next class, missed class);
- **messages**: push, bell and email only (the designs show SMS in places; there is no SMS);
- **phone, tablet and keyboard** use.

**What needs a real Google Workspace.** Meet records, and gives a full participant report, only on a **Google Workspace** account
(a university's). With a **personal Gmail** account you can still connect, create Meet links, schedule, move, cancel, remind and
join. Meet's participant list did come back for a Gmail-hosted room on dev (29 Nov: the owner's own join was read); if it does not,
attendance ends as *Meet gave no attendance … Upload the participant list*. The recording ends as *No recording found* after 24 hours: use the **CSV upload** and **Upload the recording** instead (sections 6 and 7). A **pasted
link** (Teams, Zoom) never needs Google: attendance is always the CSV, the recording always by hand. While the Google app is in
*Testing*, a connection expires after 7 days: that is how you test **Reconnect** (section 1.5).

## Links

- Students: https://wesley.odel-dev.oyeksglobal.com/ (sign in as Adeola: matric and password from the project owner) · her
  Live classes: https://wesley.odel-dev.oyeksglobal.com/live-classes
- Staff: https://wesley.odel-dev.oyeksglobal.com/staff/live-classes (Dr Funmi Bello as lecturer; Mrs Ngozi Adebayo as ODeL admin)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contract: `docs/api-b4-live.md` in odel-backend · Figma: page **D4 Live classes** in 03 Staff Web, 02 Student Web and 01 Student
  Mobile · routes: `docs/routes.md`
- Dev-only controls (Swagger, *live* group, signed in on the Wesley host): move live-service's clock (`PUT /api/v1/dev/live/clock`),
  run the jobs now (`POST /api/v1/dev/live/jobs/run`) and, when dev runs the **fake** Google (`GET /api/v1/live/google` says
  `"mode":"fake"`), post a Meet participant report or make the recording appear for a class. Reset the clock afterwards
  (`DELETE /api/v1/dev/live/clock`). Ask the project owner before using them on the shared Wesley data.

**Before you start**: Adeola is registered for CSC 201 in 2026/2027 · 1st semester, Dr Bello is CSC 201's lecturer (Academic
setup → Staffing), and CSC 201 has weeks with open dates (Course content). Have ready: a Google account you can sign in with
(Workspace if you have one, else Gmail), a phone with the Google Meet app, a short MP4 (under 50 MB), and the three CSV files at the
end of this script. Use real times: schedule test classes 15 to 20 minutes ahead so you can watch Join open.

## 1. Live classes and Google (LC-01, LC-02b)

1. Sign in as Dr Bello. The menu shows **Home**, **My courses** and **Live classes**. Live classes: title, *2026/2027 · 1st semester
   · …*, tabs **Upcoming (n)**, **Past (n)**, **Attendance by student**, course chips when she teaches more than one course, and
   **Schedule a class**.
2. The **Google Meet** card says *Not connected* with **Connect Google** (on a phone it sits above the list until connected).
3. **Connect Google** → Google's consent page with her staff email suggested → tick every box → back on Live classes with *Google
   connected* and the card *Connected · Meet links are created in …'s Google Calendar*, plus the note that a personal Gmail cannot
   record. Untick a box on Google's page → *Tick every box Google shows: we need your calendar, Meet and Meet recordings …*;
   press Cancel on Google's page → *You did not allow access on Google's page …*.
   - On dev with the **fake** Google, the consent page is a plain *Sign in with Google (dev stand-in)* form. **Known dev issue:**
     pressing Allow there currently ends on *This link has expired* (the stand-in form posts its address twice); the backend fix
     is pending. Until then test Connect on dev with the real Google mode, or ask the owner to connect the account for you.
4. **Disconnect** → *Disconnect Google?* *Classes already scheduled keep their Meet links.* → the card is back to Not connected.
   Connect again.
5. Reconnect: after 7 days (Testing app) or when the owner expires the connection, the card says *Expired* and *Your Google
   connection has expired …* with **Reconnect Google**; scheduling a Meet class says the same. You also get a bell item and an
   email.
6. Negative: as Mrs Adebayo (ODeL admin) the card is replaced by *Scheduling for a course* (a Meet class uses the course
   lecturer's Google account). The director and management see the list read only (no Schedule, no Edit/Move/Cancel).

## 2. Schedule a class (LC-02, LC-02c)

1. **Schedule a class** opens a side sheet: Course (*CSC 201 · 168 students*), *Title students will see*, Date, Starts (*Lagos
   time*), Length, **Repeat every week** with **Until**, *Note to students (optional)* with a counter, **Meeting**: *Google Meet · we
   create the link* or *Paste a meeting link*, **Tell students now by push and email**.
2. As you type, the dates are counted: *Until … · 9 classes* and the button reads **Schedule 9 classes**. Turn Repeat off → **Schedule
   class**.
3. Empty title → *Give the class a title …*; a date in the past → *Choose today or a later date.*; Until before the date or after the
   semester → the message under Until; 31 weeks → *at most 30 classes*.
4. **Clash (LC-02c)**: choose the time of another of her classes (or a busy event in her Google Calendar). An amber box under the
   time says *This time clashes with another class* (or *n dates clash …*), lists each date and what it clashes with, and offers
   **Use 6:30 pm** (*6:30 pm is free on every date*). Press it: the time changes and the box goes. Saving with a clash shows the
   same box with **Schedule anyway**.
5. Schedule **Linked lists Q&A**, Thursday 6:00 pm, 1 hour, weekly, with the note *Watch Lecture 5 first …* → the class page opens
   with *9 classes scheduled · 168 students told*. Adeola gets a push, a bell item and an email (*New live class …*) with a link
   to the class.
6. **Paste a meeting link**: a link without `https://` → *Paste the full meeting link, starting with https://.*; a Teams or Zoom
   link → the hint names the service (*Zoom link · students get it only inside the join window*). Schedule a one-off office hour
   this way: the class shows *Zoom link pasted by Dr Funmi Bello*.
7. Google not connected and Meet chosen → *Google is not connected* with **Connect Google** and **Paste a meeting link instead**.

## 3. The class page (LC-03 … LC-03e, LC-02d, LC-04)

1. Open a class: *CSC 201 · Linked lists Q&A* with its state (*Starts in 2 days*), *Thu 11 Feb · 6:00–7:00 pm · Lagos time · weekly,
   class 1 of 9 · 168 students*; **Edit**, **Move**, **Cancel class**, **Start class in Meet**. The Google Meet card: the link with
   **Copy**, *Open access …*, *Press Record when you start …*, *Students are asked to join as "Name 24/0153" …*. **Students**: *Told
   … · push and email* (Sent), *1 day before* and *30 minutes before* (Queued / Sent / Skipped with why / Stopped).
2. **Edit** (LC-02d): change the title with *This and the 8 later classes* → *Saved*; with *Tell students about the change* on,
   students get a bell item and push.
3. **Move** (LC-04): *This class only* → new date, start, length and a message → **Move and tell students** → *Class moved · 168
   students told* and a blue *Moved from Thu 11 Feb · 6:00 pm* with the message (LC-03c). *This and the 8 later classes* asks for a
   **day of the week** (LC-04c) and moves them all. A clash → the amber box with **Use …** and **Move anyway** (LC-04d). Adeola is
   told at once and her reminders follow the new time.
4. **Cancel class**: no message → the button stays off; with a message → *Class cancelled · 168 students told*; the page shows
   *Cancelled by Dr Funmi Bello · 168 students told*, the message and *Reminders stopped* (LC-03d). **Put the class back on** →
   *Put the class back on?* → *The class is back on · students told*. After the class's end time the button is gone.
5. **Meet link failed** (LC-03b; on the fake: the owner sets the next link to fail): *Google did not create the Meet link* with
   **Try again** and **Paste a link instead**; students are not told until there is a link. Try again → *Meet link created ·
   students told*.
6. **Class time** (LC-01c, LC-03e): from 10 minutes before, the list shows **Start** and the page **Start class in Meet** (opens a
   new tab). While it runs: *Live now · started 4 min ago* and *Have you pressed Record in Meet? …*; the button reads **Open the
   meeting again**.

## 4. The student's Live classes and Join (C-01, C-02 … C-04, E-21)

1. Adeola → **Live classes** (side menu; **Classes** in the phone's bottom bar). **This week**: *This week · 8 – 14 Feb* with ‹ ›
   and **Today**, seven day columns on a laptop (today highlighted), only the days with classes on a phone; each class shows the
   course, title and time; cancelled ones are struck through with *Cancelled*, moved ones *Moved*, ended ones *Recorded* /
   *Present*. A week with no classes says so and shows the next class. **See all classes** → *Upcoming* / *Past* with attendance
   and **Watch**.
2. Open the class (C-02): *THURSDAY 11 FEBRUARY*, title, *CSC 201 · Data Structures and Algorithms · Dr Funmi Bello*, *6:00 pm –
   7:00 pm (1 hour) · Lagos time*, *Google Meet*; the button is grey: *Join opens at 5:50 pm* with *Starts in 2 days*. *From Dr
   Bello* shows the note. **Good to know**: *Your attendance* with **Adeola Okafor 24/0153** and **Copy**, *About 150 MB an hour*,
   *Recording*, *Reminders* (push and email; no SMS).
3. Stay on the page until 10 minutes before: the countdown runs (*Starts in 7 min*) and **Join class** turns on by itself.
4. **Join class** → *Before you join* (C-04): *Join as* **Adeola Okafor 24/0153** with **Copy name**, the advice (*Stay 30 minutes
   or more …*), **Open the meeting** (new tab). *The meeting does not open?* (E-21): copy the link into Chrome, install the app,
   *You do not need a Google account*, with **Copy link**.
5. Join from a phone with the Meet app and from a laptop without a Google account (Meet asks for a name: type *Adeola Okafor
   24/0153*).
6. **Home** (C-07): *Live now* (or *Next live class*) with Join; after a class she missed, *You missed a class* with **Watch the
   recording** when it is ready.
7. Negative: a class of a course she is not registered for (open its address) → *You do not have access …* with **Go to
   registration**; an address of a removed class → *We could not find that class*.

## 5. Changes the student sees (E-17, E-18, E-19, E-20)

1. Cancelled (E-17): Live classes shows it struck through; the page has *This class is cancelled*, *Cancelled by Dr … on …*, the
   lecturer's message, and no Join. Push, bell and email arrived at once, even after reminders went out.
2. Moved (E-18): *Moved from Thu 11 Feb · 6:00 pm to Fri 12 Feb · …* with the message; reminders follow.
3. After the end (E-19): the button reads *Ended at 7:00 pm*; *This class has ended*, *You attended for 45 minutes* (or *You did
   not join this class · under 30 minutes counts as absent*), and the recording line (*The recording will be on the course page
   within a day.* → **Watch the recording · Week 5**).
4. Not recorded (E-20): *This class was not recorded. Ask Dr Bello or a classmate for notes …*; in Recordings it is greyed.

## 6. Attendance (LC-06 … LC-06e, LC-07)

On a **Workspace** account Meet sends the participant report within about an hour after the class (the page says *Collecting from
Meet*; **Ask Meet again** asks now). With **Gmail** the participant list may still come (it did on dev); if not, it ends as *Meet gave no attendance …*: use the CSV.
The lecturer's own join is set aside as host even when Meet shows her Google profile name (not her staff name). On the **fake** the owner
posts the report (for example Adeola 45 min, "Chidi N" 20 min, "Mummy's phone" 41 min).

1. The class page shows *Attendance · from Google Meet*: Present, Absent and Names to check, *Present (30 minutes or more) 142 of
   168, 85%*, **Open attendance · 2 names to check**.
2. **Attendance** page: title, *from Google Meet. Present = 30 minutes or more, a rule set by the ODeL office.*, **Export CSV**,
   **Ask Meet again**, **Upload participant list**; chips *All · Present · Absent · Late · Changed* with counts; live search by name
   or matric. Rows: student, centre, joined, left, time in class, *Present*, *Present · late* (joined more than 10 minutes late),
   *Absent · 20 min in class*.
3. **Names to check (LC-06b)**: each name with its minutes, *This is* (names like it first, then everyone in the class, absent
   students first) and **Not a student**. Pick a student for "Chidi N" → **Save 1 match** → *1 student matched*; his minutes are
   added (20 + any other join) and the status follows the 30-minute rule. **Not a student** sets the name aside. Your own name
   is never listed (set aside as the host).
4. **Change** (LC-06c) on a row: new status and a **Reason** (required, 3 to 300 characters) → the row shows *Changed by Dr Funmi
   Bello: …* (LC-06d) and the **Changed** count goes up. A later Meet report or CSV never overwrites it. The change is in the audit
   log.
5. **Upload participant list**: the panel lists the files we read: *Microsoft Teams* (attendance report or the older join/leave
   log), *Zoom* (participants), *Google Meet* (Workspace attendance), *A plain sheet*. Upload each CSV below → *n people read from the
   Zoom report · n matched · n names to check*. A PDF or a file with no name column → *We could not find the names in this file …*.
   An upload replaces the previous data but keeps changed rows (*This replaces the attendance you have now …*).
6. **Export CSV** downloads *student, matric_number, centre, joined, left, minutes, status, late, changed_by, reason*.
7. **Attendance by student** (LC-07): course filter and live search; *4 of 5 · 80%*, flagged *Under 50%*.
8. A centre coordinator sees only their centres' students; the director and management read only.

## 7. Recordings (LC-05 … LC-05f, C-05, C-06)

1. Before the end: *Press Record in Meet when you start …*. After a **Workspace** class with recording on: *Waiting for Meet's
   recording · We check Meet every 30 minutes for 24 hours …* (*n more checks …*) → *Copying from Google Drive* → *Being prepared*
   (this page updates by itself) → *On the course page · Week 5* with **View on course page** and **Hide from students**. Adeola gets
   *Recording ready* (push, bell, email).
2. **Hide from students** → *Hidden from students · Hidden by …*; it leaves the week and her Recordings; **Show to students** brings
   it back.
3. Nothing after 24 hours (Gmail, or Record not pressed): *No recording found* with **Upload the recording** and **It was not
   recorded**; you get a bell item and an email. **It was not recorded** → *Not recorded*; students see E-20.
4. The copy failed three times: *Could not be copied* with **Try again**.
5. **Pasted-link class**: after the end the card says *Upload the recording*. **Upload the recording** → choose the course week
   (the class's week is picked) → choose the MP4 (progress bar, keep the page open) → **Upload and attach** → *Recording attached
   to Week n*; or pick a video already in that week → **Attach**. It goes through *Being prepared* like any video.
6. Student **Recordings** (C-05): cards with title, *CSC 201 · Thu 11 Feb · 62 min*, *Week 5 · 75 MB at 360p*; a card opens the
   course player (B3: 360p default, audio only). Not recorded and being prepared are greyed. The course week shows the video
   (C-06).

## 8. Messages

Check Adeola's bell, push (installed web app or phone) and email for: new class, 1 day before, 30 minutes before, moved, cancelled,
back on, title or note changed (bell and push only when *Tell students* is on), recording ready. Each opens
`/live-classes/{id}` (the class page). Dr Bello gets *Reconnect your Google account* and *No recording found* (bell and email),
each opening `/staff/live-classes/{id}` or Live classes. No SMS anywhere.

## 9. Sizes, access and keyboard

- Phone (360–390 px): the class list becomes cards with Start or Open; the schedule sheet, move, cancel, change and upload panels
  fill the screen and scroll inside with their buttons visible; the week view shows only days with classes; the Join sheet fits.
  Laptop 1440×900: the list sits beside the Google card; nothing runs off the bottom.
- The university's crest is there as the page appears.
- Keyboard: Tab through the schedule sheet (switches with Space), radio cards, the clash's **Use …** button, the Join sheet's
  **Copy name** and **Open the meeting**; Esc closes every panel.
- Roles: a lecturer sees only her own courses (another course by address → *We could not find that* or *You do not teach …*);
  read-only roles get *You can view this class but not change it …* if they try a change; a student never reaches a staff page.

## CSV files for section 6

`teams.csv` (Teams attendance report):

```
Name,First Join,Last Leave,In-Meeting Duration,Email,Role
Adeola Okafor 24/0153,2/11/27 5:58 PM,2/11/27 7:02 PM,1h 4m,,Attendee
Chidi Nwosu 24/0154,2/11/27 6:12 PM,2/11/27 6:40 PM,28m,,Attendee
Ade O.,2/11/27 6:03 PM,2/11/27 6:44 PM,41m,,Attendee
```

`zoom.csv` (Zoom participants, one row per join; rows add up):

```
Name (Original Name),User Email,Join Time,Leave Time,Duration (Minutes),Guest
Adeola Okafor 24/0153,,02/11/2027 06:01:00 PM,02/11/2027 06:30:00 PM,29,Yes
Adeola Okafor 24/0153,,02/11/2027 06:32:00 PM,02/11/2027 06:50:00 PM,18,Yes
Big Brother,,02/11/2027 06:05:00 PM,02/11/2027 06:55:00 PM,50,Yes
```

`plain.csv` (a plain sheet):

```
name,minutes
Adeola Okafor 24/0153,45
Chidi Nwosu 24/0154,20
```

Expected: Teams → Adeola present (64 min), Chidi absent (28 min), *Ade O.* to check; Zoom → Adeola present (29 + 18 = 47 min),
*Big Brother* to check; plain → Adeola present, Chidi absent.

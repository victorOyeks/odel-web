# QA script · B3 Teach and learn, and My profile (dev)

## Purpose

This script tests **phase B3**. Dr Funmi Bello (lecturer, CSC 201 Data Structures and Algorithms) fills **Week 5 · Linked lists II**
of 2026/2027 · 1st semester with a lecture video, a PDF of notes, PowerPoint slides (turned into a compressed PDF), a link and a
text page, and posts an announcement. Adeola Okafor (WU/ODL/24/0153, Akure) watches the lecture at 360p on her phone, switches to
audio only, reads the slides and marks the page done; Dr Bello sees her progress. Adeola then updates her profile (phone, email,
address, next of kin, password, recovery codes, devices), asks to correct her surname with proof and sends a new photo; Mrs Ngozi
Adebayo (ODeL admin) reviews both. It covers:

- the **lecturer's** My courses (T-01), course overview and empty course (T-02, T-02b), copying last session's course (T-06),
  weeks and their open dates (T-03d, T-03g, T-06b), items: upload, link, page, rename, hide, move, reorder, replace, upload again,
  delete (T-03 … T-04b), announcements to everyone, inactive or chosen students (T-05, T-05b), students' progress (T-07, T-07b),
  settings (T-08);
- the **student's** My courses (L-03), course page (L-04), week (L-05), closed week (E-16), empty course (E-11), video player
  (L-06, L-07, L-08, E-10), PDF and slides (L-09), link (L-05b), text page (L-09b), Home "Continue where you stopped";
- **My profile** (L-14 … L-14j): phone, email with a code to the new address, password, recovery codes and the "Use a recovery
  code" path on Forgot password, signed-in devices, home address, next of kin, photo (waits for the ODeL office), corrections with
  proof;
- the **ODeL office's** Profile requests page (counts, live search, proof, approve, decline) and the **Changes** on the student
  record (W-22b);
- **low data**: student pages stay under 500 KB, every item says its data cost before it loads, videos start at 360p;
- **phone, tablet and keyboard** use.

Videos on dev go to **Bunny Stream** (trial credits end about 11 Dec 2026): upload **small** test clips only (under 50 MB, a minute
or two). Use Gmail plus-addresses for any email change so the codes reach you.

## Links

- Students: https://wesley.odel-dev.oyeksglobal.com/ (sign in as Adeola: matric and password from the project owner)
- Staff: https://wesley.odel-dev.oyeksglobal.com/staff/sign-in (Dr Funmi Bello as lecturer; Mrs Ngozi Adebayo as ODeL admin)
- Emails the platform sent (dev only): https://odel-console-dev.oyeksglobal.com/api/v1/dev/emails
- Contracts: `docs/api-b3-content.md`, `docs/api-b3-profile.md` in odel-backend · Figma: page **D3 Teach and learn** in 02 Student
  Web, 01 Student Mobile and 03 Staff Web; profile frames L-14 … L-14j · routes: `docs/routes.md`

**Before you start**: Adeola is registered for CSC 201 in 2026/2027 · 1st semester (Registration shows her slip), and Dr Bello is
CSC 201's lecturer for 2026/2027 (Academic setup → Staffing). Have ready: a short MP4 (under 50 MB), a small PDF, a small PPTX, a
ZIP file, a JPG photo of a face, and a PDF or photo of a document for proof.

## 1. My courses and the empty course (T-01, T-02b, T-06)

1. Sign in as Dr Bello. The menu shows **Home** and **My courses**. My courses lists only the courses she lectures this semester,
   each with the number of students and **Not started** or **n of m weeks ready**. The semester box switches to last session's.
2. A course with no weeks shows *Course is empty* and **Set up course**. Open it: the overview says students see "nothing here
   yet", with **Copy last session's course** (only when an earlier session of the course has content) and **Add the first week**.
3. **Copy last session's course** → choose the session → **Copy course**: a green banner says *Course copied · n weeks into …*, lists
   anything left out (videos still preparing or failed), and every week reads **No open date**. Copy again → the button is gone
   (the course is no longer empty). The API refuses a copy into a course with weeks: *Copy only into an empty course.*
4. Negative: as Dr Bello, open a course she does not teach by its address → *We could not find that* (never another lecturer's
   course).

## 2. Weeks and open dates (T-03d, T-03g, T-06b)

1. Content tab → **Add week** with no title → *Give the week a title, like "Hashing".* Add **Week 5 · Linked lists II** opening
   today with the note *Watch lecture 5 before Thursday's live class.* → *Week 5 added · opens …*; the left list shows
   *Empty · released*.
2. Add **Week 6 · Stacks and queues** opening next week → *Empty · opens Mon …* in amber.
3. **Edit week** on Week 6: change the date → *Week 6 now opens …*; tick **Hide this week from students** → the list says *Hidden
   from students*; untick it. **Delete week** on a week with items → *Move or delete this week's n items first.*; on an empty
   week → deleted (later weeks keep their numbers).
4. **Set open dates** (top right): week 1 opens on a Monday, every 7 days, only weeks with no date → *n weeks dated, from …*.

## 3. Items and uploads (T-03, T-03b, T-03c, T-04, T-04b)

1. Week 5 → **Upload files** (a side panel): drop the MP4, the PDF, the PPTX and the ZIP together.
   - ZIP → red line *we cannot use this file. Upload a video, audio, PDF, PowerPoint or Word file.* (nothing is created);
   - the MP4 shows *x MB of y MB · n%* with a bar, then *Uploaded · preparing for low data (about 20 minutes)*;
   - the PDF → *Ready*; the PPTX → *Uploaded · converting to a compressed PDF*.
   You may close the panel while it uploads: a blue banner keeps *Uploading … Keep this page open*, and leaving the page asks
   first.
2. Interrupt a video upload (turn Wi-Fi off for 20 seconds, then on): the bar stops and carries on from where it stopped. Close the
   laptop lid mid-upload, open it: it resumes. Reload the page in the middle: the item stays *Uploading*; its ⋮ → **Resume upload
   (choose the file)** → pick the same file → it continues from where it stopped (not from zero).
3. The item list re-checks every 10 seconds: the video goes **Preparing for low data** → **Ready** with *Video · n min ·
   240p/360p/480p + audio ready*; the slides go **Converting** → **Converted** with *PowerPoint → PDF · 3.4 MB → 1.1 MB* (or **Kept
   as the original file** where conversion is not possible).
4. A video that fails at the host shows **Failed** in red with the reason; ⋮ → **Upload again**.
5. **Add link**: an address without `https://` → *Paste the full address, starting with https://*; save *Visualgo: linked lists* →
   *Link added*, meta *Link · visualgo.net · students are warned it uses data*.
6. **Add text page** *How to prepare for Thursday's Q&A* → *Page added*, **Published**, *Text page · 1 min read*.
7. Item ⋮ menu: **Rename** → *Renamed*; **Hide from students** → *Hidden from students* and a grey *Hidden* chip (students do not
   see it); **Show to students**; **Move to another week** → *Moved to Week 6*; **Replace the file** (choose a new PDF: students keep
   the old one until the new one is ready); **Delete** → *Delete Week 5 …? Students lose access. n have opened it.* → deleted.
8. The ↑ ↓ arrows reorder items; reload: the order is kept and students see the same order.
9. Uploads that are too big: a video over 2 GB → *Videos can be up to 2 GB. Shorten the video or export it at a lower quality, then
   try again.*; a Keynote file → *Export Keynote files to PowerPoint or PDF first.*

## 4. The student's courses, course and week (L-03, L-04, L-05, E-11, E-16)

1. Sign in as Adeola on a phone (or 390 px wide). Tab **Courses** (side menu: **My courses**): one card per registered course with
   the lecturer, *n of m weeks done* and a bar, and *Now: Week 5 · Linked lists II*. A course with nothing yet says *Nothing added
   yet.*
2. A student who has not registered sees *Register your courses first* with **Go to registration**.
3. Open **CSC 201**: the title, *Dr Funmi Bello · 3 units · 2026/2027 · 1st semester*, **Course progress** with a bar, and the
   weeks: done weeks *Completed* (green tick), the current one *In progress*, closed weeks with a padlock and *Opens Mon 7 Dec*.
4. Open a closed week → *Opens Mon 7 Dec* page: *Week 6 opens … Come back then.* with **Go to Week 5** (E-16).
5. Open a course the lecturer has not filled → *Nothing here yet · Dr … has not added anything to this course yet …* (E-11). An
   open week with no items → *Nothing here yet. Dr Funmi Bello has not added this week's materials.*
6. **Announcements** tab lists Dr Bello's announcements; **About** shows the outline, the objectives and how it is assessed.
7. Week 5: the note from Dr Bello, then the items in Dr Bello's order. Every item says its data cost before you open it: the video
   *≈ 41 MB at 360p*, the PDF its size, the link *visualgo.net*, the page *under 10 KB*. The video still preparing reads *Not ready*.
8. Low data: with the browser's network panel open (Disable cache ticked), the course page and the week page each load **under
   500 KB** in total.

## 5. Watching (L-06, L-07, L-08, E-10)

1. Open **Lecture 5**. Nothing plays and nothing downloads until you press play. The dark panel says *Plays at 360p: about 41 MB
   for the whole lecture (2.3 MB a minute)* with **Play at 360p** and **Audio only · 6 MB**. Below: Auto, 240p, **360p (default)**,
   480p, each with its size, and Audio only with *saves about 85% of the data*.
2. Play. Back 10 s, forward 10 s, drag the bar, change the speed to 1.5x and 2x: the voice speeds up.
3. Choose **240p** while it plays: it carries on at the same place. Choose **Audio only**: the picture goes, *Audio only* shows,
   the sound continues from the same place. Back to 360p.
4. Watch 2 minutes, close the tab, come back: *We saved your place at 2:0x* and the button reads **Resume at 2:0x**. Home shows
   **Continue where you stopped · CSC 201** with the lecture and *2 of 18 min*.
5. Watch to the end (or 90%): *Marked done*; the week shows the video **Done**. Skipping to the end without watching does not mark
   it done.
6. iPhone Safari and Android Chrome both play (Safari plays HLS itself; Chrome through the player's HLS library).
7. A video still preparing (E-10): *Being prepared for low data · Dr Funmi Bello uploaded it n minutes ago; check back in about 20
   minutes.* with **Next: …**. A failed one: *This lecture could not be prepared …*
8. If the video cannot load (switch the network off): *This video did not load. Check your connection and try again, or switch to
   Audio only to use less data.* with **Try again**.

## 6. Notes, slides, link and page (L-09, L-05b, L-09b)

1. **Week 5 notes** (PDF): name, *PDF · 1.2 MB · 14 pages* first; **Open PDF · 1.2 MB** opens the browser's viewer in a new tab;
   **Show it on this page** shows it inside the page. Back in the week it is **Done**.
2. **Week 5 slides**: *turned into a PDF so it opens on any phone* when converted (the PDF is often smaller than the slides, but not always: tiny decks can grow); when kept as the original file, a blue note says an app is
   needed to open it.
3. **Visualgo** (link): the site, Dr Bello's note, the warning *This leaves the portal and uses your mobile data.*, **Open link**
   (new tab). It counts as done.
4. **How to prepare…** (page): the text, then **Mark as done and continue** → the next item (or the week). The week shows it
   **Done**; *This week* shows the new count and percentage.
5. Not registered: another student opening the item's address gets *You are not registered for this course* (403), never the
   file.

## 7. Announcements (T-05, T-05b) and progress (T-07, T-07b)

1. As Dr Bello → Announcements: send to **All students** with no title → *Give the announcement a title.* Fill in *Week 5 is up;
   live class on Thursday*, keep **Also send by email** → **Send to n students** → *Sent to n students*. It appears under **Sent**.
2. Adeola gets the bell item and the email (check the dev email log); the course page shows it under Announcements.
3. **Edit** it: the new text shows on the course page; no second email is sent.
4. Students tab: chips **All**, **Inactive 14+ days**, **Behind schedule**, **Not started** with counts; typing in the search filters
   as you type (no button). Each row: centre, progress bar and %, videos watched (*1 of 5*), minutes, last active (red when
   inactive), status. **Export** downloads a CSV with the same columns.
5. **Details** on Adeola (T-07b): her weeks (*n of m*, Done) and each video's minutes and %.
6. **Message inactive students (n)** opens Announcements with *Inactive students* chosen and four names *and n more*.
   **Students I choose**: live search, tick two, **Send to 2 students**.
7. Coordinator (Mrs Bisi Ade): **Course progress** in the menu; sees only Akure's students and cannot change anything (*View
   only*; changes → *You can view this course but not change it …*).

## 8. My profile: contact and security (L-14 … L-14g, L-14j)

1. Adeola → **My profile** (side menu, or tap the avatar). Study record: programme and centre *Set by the university*; name, date of
   birth and gender with **Request a correction**. Contact and security: phone, email, password, recovery codes, signed in on.
2. **Phone → Change**: an invalid number → *Enter a Nigerian mobile number, like 0803 412 4417.*; a wrong password → *That password
   is not right. n tries left …* (you stay on the dialog); the right one → *Phone number saved*; the email *Your phone number was
   changed …* arrives. (Within an hour of activation the first phone save does not ask for the password.)
3. **Email → Change**: your own address → *That is already your email.*; another student's → *This email is already used by another
   account.*; a new Gmail plus-address and your password → **Send code** → the 6-digit code arrives **at the new address**; a wrong
   code → *That code is not right …*; **Send a new code**; the right code → *Email changed to … Sign in with it from now on.* The
   old address gets *Your email was changed …*. Sign out and sign in with the new email.
4. **Password → Change**: different new passwords → *The two passwords do not match.*; same as current → *Your new password must be
   different …*; success → *Password changed. Other devices are signed out.* (another browser signed in as Adeola is signed out).
5. **Recovery codes → Make codes** with the password: 8 codes shown **once** (**Print**, **I have saved them**). Open again: only
   *8 of 8 left*; **Make new codes** replaces them (the old ones stop working).
6. **Signed in on → Manage**: this browser and other devices with when they signed in; **Sign out** one, **Sign out others** →
   *Signed out n other devices.*
7. **Home address** and **Next of kin**: add, change, remove; a missing state → *Choose a state.*; a bad phone for next of kin →
   *Enter a Nigerian mobile number …*.

## 9. Forgot password with a recovery code (M-10, E-03)

1. Signed out → **Forgot password** → *Cannot open your email? Use a recovery code* (also inside *I can't access this email* on the
   code screen, and on the *We have no email address for you* message).
2. A wrong code → *That recovery code is not right. n tries left before sign-in pauses for 15 minutes.* A student with no codes →
   *You have no recovery codes. Ask the ODeL office at …*.
3. A saved code → *Recovery code accepted · 7 left* → new password → signed in. The same code a second time is refused. Her email
   gets *A recovery code was used …*.

## 10. Photo and corrections (L-14h, L-14i) and the ODeL office's review

1. **Change photo**: a PDF → *Choose a JPG or PNG photo.*; a large phone photo → the preview is a square crop; **Send for approval**
   → *Photo sent · waiting for the ODeL office*. The page shows *New photo waiting for the ODeL office*; the old photo stays.
2. **Request a correction**: no proof → *Add a document that shows the right spelling (proof is required).*; *Surname spelling*,
   *On record now* Okafor, *Should be* Okafur, a note and a 412 KB PDF (*Uploaded*) → **Send request** → *Request sent …*. A second
   surname request → *You already asked to correct your surname …*. The value already on record → *That is what we have on record
   now.* **My requests** lists both with **Withdraw**.
3. As Ngozi: the menu shows **Profile requests** with a count. The page: *Waiting*, *Corrections*, *Photos* cards; chips; live
   search by name or matric; *Show* filter. Oldest first.
4. Open the correction: *On record now* / *Should be*, Adeola's note, the proof (opens in a new tab), *If you approve …*. **Decline**
   with no note → *Write a short note (5 to 500 characters) …*; decline a test request with a note → Adeola gets the email with it.
5. **Approve** the surname → *Approved. Adeola Okafur's record is updated …*; the Students list, her slip and her profile show the
   new surname; her email arrives.
6. Open the photo request: the current and new photo side by side; approve → her profile shows the new photo.
7. Approving twice (two tabs) → *This request was already approved by Mrs Ngozi Adebayo.*
8. Students → Adeola's record: **Contact details from the student** (address, next of kin) and **Changes** list every change
   (phone, email, address, surname, photo) with when, who and how (*By the student*, *Approved request*, *By the ODeL office*).
9. The ODeL director sees Profile requests read only (no Approve or Decline).

## 11. Sizes, access and keyboard

- Phone (360–390 px): course cards, weeks, items, the player (buttons and quality chips wrap), every profile dialog, the upload
  panel, the content editor (status chips under the titles) and Profile requests (list, then the request with **All requests**)
  fit with nothing cut off; dialogs scroll inside with the buttons visible. Laptop 1440×900: no dialog runs off the bottom.
- The university's crest is there as the page appears.
- Keyboard: the player's buttons, quality chips and speed work with Tab, Space and Enter; item ⋮ menus close with Esc; dialogs
  close with Esc.
- Roles: a lecturer sees only their own courses; management and the director read course content; only the ODeL admin decides
  profile requests; a student never reaches a staff page.

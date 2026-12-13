# API

## Power Apps / Dataverse adaptation

A separate `HKI Skemaer` solution and canvas app were created in Power Apps on 2026-11-02. This does not change the Next.js app or its database. Environment: `a77fc5ca-7da7-e447-927d-8d40a466b252`; solution: `7fad1630-01d7-f111-a05b-70a8a5a65c3c`; canvas app: `cba69863-01d7-f111-a05b-70a8a5a65c3c`; saved plan: `7eaf1630-01d7-f111-a05b-70a8a5a65c3c`.

The adaptation uses five related Dataverse tables: Elev (`Elever` in Power Fx), Lektion (`Lektioner`), Tidsrum, Udbud, and Elevplacering (`Elevplaceringer`). The canvas workspace has recurring Monday–Friday shared and individual timetable grids, student name search, click-to-edit module dialogs, shared lesson offerings, module teacher/room/description overrides, personal notes and private lessons. Students, lessons and time rows have generated maintenance forms. No statistics, drag-and-drop or custom user administration is included.

The custom dialogs check duplicate offerings and mandatory-slot conflicts before saving. Clearing a student cell requires a checkbox; removing an offering is refused while student placements reference it. Mandatory lessons are rendered once on every student's timetable, and break cells cannot be edited as lesson cells. These are app-side checks, not a verified transactional Dataverse validation layer. The generated plan's proposed validation/copy flows are not implemented merely by saving that plan.

Power Apps generated demonstration records in the new tables; no existing HKI student data was imported. Generated Tidsrum fields are `Start Time`, `End Time`, `Sort Order`, `Type`, `Active` and `Tidsrum Label`; time values currently use date/time columns. The custom grid uses the time-row label. Lesson archiving uses `Active`; student archiving uses `Aktiv`. Preview checks verified grid rendering, student selection, editing dialogs, navigation to/from student maintenance and saving/reloading a module description (restored after the test). Publication, sharing, server-side uniqueness and cross-record validation must be verified separately before this adaptation is treated as production-ready.

Staff schedules are loaded in one workspace payload and edited through authenticated server actions. The browser does not call a public HTTP API.

## Workspace

`loadWorkspace` returns the signed-in user, the active department, and that department's students, teachers, pickup board, taxi rows, action plans, lessons, time rows, slot lessons, assignments, ignored multi-lesson overlaps, and manageable users.

Teachers are a department list of their own. They are not user accounts. A teacher has a name and an optional note. The pickup board (`Henteordning`) has one column per weekday. The top row stores at most one teacher who drives out that day. Under that, each day lists the students to be picked up, in the order they were added. A student can be listed on more than one day, and only once on the same day. Deleting a teacher clears a day they were driving. Deleting a student removes them from the board and from Taxa. Deleting a department removes its teachers, pickup rows, and taxi rows with the rest of its schedules.

A slot lesson is one lesson offered in one time row on one weekday. It can exist before any student is assigned. An assignment is one student, one time row, one weekday (`0` Monday through `4` Friday), and one lesson that is offered in that module. A student can have more than one lesson in the same row and weekday. That is uncommon. An obligatory lesson still belongs to every student, and any other lesson they already have in that module stays.

Time rows are shared by every student. A row is either `lesson` (individual lessons) or `admin` (a break or lunch that spans all five weekdays).

A lesson stores one of seven schedule colors: Grøn, Blå, Gul, Rosa, Lilla, Turkis, or Grå. Creating or editing a lesson shows those colors as swatches.

A lesson can store a description. It is shown on Ugeskema and on each student's timetable. Right-click a lesson on Ugeskema and choose **Rediger denne lektion** to set a teacher, location, and description for that module only. An empty field uses the lesson's own value. Ugeskema and the student's timetable show the teacher and location with icons. A student's own note still replaces the description on that student's timetable.

A lesson can be **Obligatorisk**. Wherever that lesson is offered, every student has it, and Ugeskema shows the lesson without student names. Other lessons can be offered in the same module. A student who already has one keeps it and also has the obligatory lesson. The obligatory lesson itself is not assigned student by student.

A student timetable can also hold a **særlig lektion**: a name, color, teacher, location, and description that exist only for that student in that module. It is not offered on Ugeskema and does not list the student there. It can sit beside the student's shared lessons in that module. Clearing the cell removes it.

An assignment can store a note. That note replaces the module description on that student's timetable only. Ugeskema keeps the module description.

## Views

Each view is its own route. The shell stays mounted, so the open department, unsaved optimistic edits, and dialogs survive navigation. Edits show up immediately and stay editable while earlier saves are still being sent. Those saves run one after another, and the screen reloads from the database once the queue is empty. A signed-in visit to `/` goes to `/ugeskema`, or to `/indstillinger` when a system administrator has no department yet.

The shell is two columns. A narrow rail lists **Skema**, **Planlægning**, **Personer**, and **Indstillinger**. Hovering a rail icon shows that name. The column beside it lists that module's pages. **Kommandoer** sits at the top of that column. The signed-in name and a DiceBear initial-face avatar sit at the bottom. That control opens a popover for the active department, **Skift kode**, and **Log ud**. Choosing a rail icon opens the module's first page. Kiosk still has no shell.

**Kommandoer** opens a panel near the top of the screen. The search field is the header. An empty search lists recent commands, then the rest in this order: Skema, Lektioner, Statistik, Henteordning, Actionplan, Taxa, Elever, Undervisere, Indstillinger, Afdelinger, Tidsrum, Brugere, Konto, and Hjælp. A page command sits in that page's group. Slet elev is under Elever, and Taxa is its own group beside Henteordning and Actionplan. Typing also finds elever, undervisere, and lektioner. Arrow keys move the highlight, Enter runs the row, and Escape closes the panel.

| Route                                 | Shortcut   | What it shows                                                               |
| ------------------------------------- | ---------- | --------------------------------------------------------------------------- |
| `/ugeskema`                           | Cmd/Ctrl+1 | Choose the lessons offered in each module, and move students between them. Shown as Ugeskemaer under Skema. |
| `/kiosk`                              |            | The Ugeskema with no shell, fitted to the screen width.                     |
| `/skemaer` and `/skemaer/[studentId]` | Cmd/Ctrl+2 | One student's timetable. Click a slot to pick an offered lesson. Shown as Elevskemaer under Skema. |
| `/henteordning`                       | Cmd/Ctrl+7 | Who drives each weekday, and which students are picked up. Under Planlægning. |
| `/taxa`                               | Cmd/Ctrl+9 | Which taxi firm each student uses. Under Planlægning.                         |
| `/actionplan`                         |            | One weekday action plan: morning fields, Formiddag and Eftermiddag from that day's Ugeskema, custom rows, and notes. Under Planlægning. |
| `/elever`                             | Cmd/Ctrl+3 | Student list. Under Personer.                                               |
| `/undervisere`                        | Cmd/Ctrl+8 | Teacher list, separate from user accounts. Under Personer.                  |
| `/lektioner`                          | Cmd/Ctrl+4 | Lesson library. Under Skema.                                                |
| `/statistik`                          | Cmd/Ctrl+6 | Coverage, load across the week and the day, and lists of gaps. Under Skema. |
| `/indstillinger`                      | Cmd/Ctrl+5 | One settings section: Afdelinger, Tidsrum, or Brugere.                      |

Opening a student from Elever, or clicking a name on Ugeskema, goes to `/skemaer/[studentId]`.

### Mobil

Below 720px the icon rail stays on the left. Tapping a module opens its page list over the content. Choosing a page closes that list. The page title stays above the content. There is no bottom tab bar.

Ugeskema, a student's timetable, and Henteordning show one weekday at a time, chosen with Man, Tir, Ons, Tor, and Fre. The choice starts on today when today is a weekday, otherwise Monday, and it stays while you switch bars. Desktop and print still show Monday through Friday. Elever, Undervisere, and Lektioner stack each row instead of scrolling sideways.

On a phone, **Rediger** leaves the day on screen. A bar at the bottom of the screen, to the right of the rail, opens **Lektioner** or **Elever** as a sheet. Choosing a lesson closes the sheet; tap a module to offer it there. Choosing an elev closes the sheet; tap a lesson to add them. **Vis skema** closes the sheet without a choice. A × on a student's name removes that student from the lesson. Dragging a lesson or student stays on a wider screen.

### Indstillinger

`/indstillinger` shows one section at a time. The submenu links are `/indstillinger?sektion=afdelinger`, `sektion=tidsrum`, and `sektion=brugere`. With no query, the first section the account may see is shown. **Afdelinger** is only for a system administrator. **Tidsrum** needs an open department. **Brugere** needs an account that may manage users.

**Tidsrum** lists the department's time rows. **Tilføj tidsrum** and **Rediger tidsrum** ask for start and end, then two tabs: **Undervisning** and **Fælles aktivitet**. **Undervisning** is an individual-lesson row and has no name. **Fælles aktivitet** shows **Navn**, which is required, and is used for breaks and similar bands. Saving a shared activity asks for confirmation when the row already exists, then removes lessons in that row. Start must be before end. A row may overlap other rows in the same department.

**Brugere** is its own section when the account may manage users. **Tilføj kollega** and **Rediger bruger og adgang** choose a system role, and a role for each department, from menus that open inside the dialog. Editing a user includes **Ny adgangskode**. Leave it empty to keep the current password. A new password signs that person out, and they can sign in with it at once. Changing your own password also asks for the current one, and your session stays signed in. **Nulstil adgangskode** still sets a temporary password that must be changed at the next login. A department administrator cannot change the password of an account shared with another department.

### Statistik

`/statistik` reads the workspace already loaded for the department. It does not call a separate endpoint.

Figures: students, occupied seats, coverage, private lessons, modules with no offered lesson, students with no lesson, students missing at least one module, and students who have more than one lesson in the same module. Each figure is a card with a colored bar inside its padding, and links to its own page:

| Figure                | Route                           |
| --------------------- | ------------------------------- |
| Elever                | `/statistik/elever`             |
| Pladser               | `/statistik/pladser`            |
| Dækning               | `/statistik/daekning`           |
| Særlige lektioner     | `/statistik/saerlige-lektioner` |
| Ledige moduler        | `/statistik/ledige-moduler`     |
| Elever uden lektioner | `/statistik/uden-lektioner`     |
| Mangler et modul      | `/statistik/mangler-modul`      |
| Flere lektioner       | `/statistik/flere-lektioner`    |

Those pages break the figure down further: per student, per weekday, per time row, and, for coverage, the formula and the modules that leave cells empty. A student name opens that student's timetable. Coverage is occupied seats divided by students times the modules that are not obligatory. An obligatory lesson is left out of seats, coverage, teacher load, the busiest modules, and each student's lesson count. It is not an empty module. The coverage page leads with that percentage, how many seats are filled and empty, how students fall into coverage bands, and a column for each weekday. A student row draws the week as a grid: Monday to Friday, one cell per lesson row. A filled module is green, an obligatory module is gray, and an empty module is light gray. The same grid is used on Elever, on Elever uden lektioner, and on Mangler et modul. Ledige moduler, and the coverage page, also draw the week as a map of which modules have an offering. A student is missing a module when that cell has no shared lesson and no særlig lektion. A særlig lektion counts as a seat and as load for its teacher, and it does not fill the module on Ugeskema.

Stacked bar charts, Monday to Friday:

- **Pladser hen over ugen** stacks shared seats and private lessons.
- **Belægning gennem dagen** stacks seats in each time row by weekday.
- **Undervisere hen over ugen** stacks seats by teacher. More than five teachers collapse into **Øvrige**. An empty teacher is **Uden underviser**.

Lists below the charts name students with no lessons, lessons never offered, offerings with no students, students in more than one lesson in the same module, and the busiest offerings. A student name opens that student's timetable. A lesson name opens the lesson editor.

**Flere lektioner** counts students who are placed in two or more lessons in one module. An obligatory lesson is not one of those placements. Each row is one student in one module, and the card counts distinct students. The three-dot menu on a row has **Ignorer**. That row stays out of the count until something in that module changes: the lessons offered, who is placed in them, a særlig lektion, or a hvil. The same student in another module is unchanged. The ignore is stored for the department and is shared by everyone who opens Statistik.

### Henteordning

`/henteordning` is a Monday–Friday table. **Kører** is the teacher who drives out that day. Choose **Ingen** to clear the day. **Hentes** lists the students to pick up, with **Tilføj elev** and a remove control on each name. The list is empty until someone is added. Teachers are created on Undervisere.

### Taxa

`/taxa` lists one row per student: the student, and the taxi firm. **Tilføj række** adds a student who is not already listed. The firm field is a text input with the firms already used in the department. Typing filters that list. A name that is not already there is offered as **Tilføj** followed by the typed name. Choosing it stores that spelling on the row. The same spelling, ignoring capitals, is reused so later counts stay together. There is no separate table of firms. A student can be on the list once. Deleting the student removes the row.

### Actionplan

`/actionplan` shows one weekday at a time. Man, Tir, Ons, Tor, and Fre sit to the left of **Nulstil** and **Udskriv**. **Nulstil** asks for confirmation, then clears that day's morning fields, general notes, lesson notes, and changed teachers. Extra rows stay. The choice starts on today when today is a weekday, otherwise Monday, and it is the same choice as Ugeskema and Henteordning. **Udskriv** prints that day on one A4 portrait page. The shell, the day tabs, and the controls for adding or removing a row are left off the printout. Each note row has extra height on the printout so a note can be written by hand. A crowded day uses a slightly shorter row so the sheet still fits that page.

The weekday name is its own row across the top of the sheet. A gap separates that morning band from Formiddag, and another gap separates Formiddag from Eftermiddag. Under the weekday, the morning band is four centered text areas for that department and weekday, in this order: Morgenmøde, Morgensamling, Hentning, and Køkken. Each field can hold several lines and grows with the text, so the field does not scroll inside itself. The sheet has no border of its own. The table lines are the edge. Hentning starts from that day's pickup board: the driver on the first line, then the students in parentheses on the next line, separated by commas. Editing it keeps your text and shows a revert control on the right, left off the printout. Revert, or the day's reset, follows the pickup board again. The pickup board itself is unchanged.

Formiddag and Eftermiddag are built from the lessons offered on Ugeskema that weekday. A lesson row that starts before the Frokost band is Formiddag. A lesson row that starts at Frokost or later is Eftermiddag. A department with no Frokost band splits the day at 12:00. Pause and Frokost are not listed. The same lesson is one row in a half. The row follows the first time it is offered, then the saved offer order. Underviser starts as the teacher set on that module, or the lesson's own teacher when the module has none. Several teachers are joined with ` / `. The name can be edited on the action plan. A revert control sits to the right of a changed name and is left off the printout. The timetable itself keeps its teacher. An obligatory lesson is included. A særlig lektion and a hvil are not.

**Tilføj række** adds a row under the generated rows in that half. The row has an activity name, an underviser, and its own note. It can be removed. It is shown in the gray lesson tone. Generated rows use the lesson color.

Each generated lesson and each custom row has its own Noter field. A generated note is stored for that lesson in that half of that weekday. A custom note is stored on the row. Neither reads or replaces a lesson description or a student's note. On the printout a note is the text in that cell, and the cell is tall enough to write in by hand. It keeps the table line under it, without extra rules stacked inside. Formiddag and Eftermiddag stay readable when that half has only one row: the label sets the height of the rail. Text is saved when the field loses focus.

Under Eftermiddag, **Noter** is one general note for that weekday. On screen it is a text area that grows with the text. On the printout the text area is left off and the cell is a writing block about 36mm tall, tall enough to add a note by hand. Typed text is shown in that block, and the block grows when the text needs more room. The note is stored with that day's morning fields. An empty note clears it. A later save of the morning fields keeps the note when the request does not send one.

### Undervisere

`/undervisere` lists teachers for the department: name, optional note, and how many weekdays they drive. Create, rename, search, and delete them here. Deleting a driver leaves that weekday without one. The list is not the user accounts under Indstillinger, and it does not fill the teacher field on a lesson.

### Ugeskema

Same columns (Monday–Friday) and time rows as Skemaer, including break and lunch bands. The view has no student picker.

On screen and in print, lesson cards stretch to fill each day's module to the height of the tallest day in that time row. Extra height is shared between the cards while preserving the space their content needs and the small gaps between cards. A card grows with its title, teacher, location, note, and student names, so that text stays on the card's own background. Print cards keep their content visible and avoid page breaks inside individual cards.

Student names are listed in Danish alphabetical order, separated by commas. Click a name to open that student's timetable on Skemaer.

**Rediger** turns on edit mode for the whole grid. The lesson and student list opens as a column to the right of the page menu. It is 20rem wide, the full height of the window, and scrolls on its own. Below 801px it stacks above the timetable instead. On a phone the day stays on screen, and that list opens from the bar under the day. See Mobil. It has two tabs, **Lektioner** and **Elever**, and scrolls on its own. While a lesson or student is dragged, holding it near the top or bottom of the window scrolls the timetable. On **Lektioner**, drag a lesson onto a module, or select it and click the module, to offer it there. On **Elever**, search for a student and drag them onto a lesson in the grid. That adds the student to that lesson in that module and leaves any other lesson they already have there. The same lesson is offered once per module and stays visible with no students. Each offered lesson shows a drag handle and a remove control. Click its title to edit the lesson. Drag the handle onto another lesson in the same module to change their order. The top half of a card inserts before it, and the bottom half inserts after it. That order is saved and used on Ugeskema, on each student's timetable, and in print. Drag the handle onto another module to move the lesson there. New lessons are added at the bottom of the module. Students in that lesson move with it, and a student who already has a different lesson in the target keeps both. Drag it off the grid, or remove it from the block, to take it off the module. If students are assigned, that removal asks for confirmation and then clears those assignments. Names become chips in the lesson color. A chip can be dragged onto a lesson in any module, including another day. The student leaves the original lesson. If they are already in the lesson they are dropped on, they stay where they were. Right-click a chip and choose **Fjern**, or drag the chip off the timetable, to take that student off that lesson only. Another lesson they have in the same module stays.

**Færdig** leaves edit mode. The side panel, drag handles, and remove controls disappear, and names go back to the comma-separated list.

**Udskriv skema** prints the comma-separated list on A4 portrait, without the title or department name. Chips, the side panel, and the edit control are left off the printout. A student's timetable on Skemaer still prints in A4 landscape with its heading.

**Kiosk** opens `/kiosk`. The shell, toolbar, footer, and menus are left off, and student names are plain text. The grid keeps the width of the screen. When that makes it taller than the screen, the rows pan down to the last row, hold, then pan back to the top. Monday through Friday stay at the top. Escape returns to `/ugeskema`. The view reloads from the database about once a minute.

### Skemaer

One cell holds the selected student's lessons for that row and weekday. Each card fills the height of that module. A module with more than one lesson stacks a card for each, and they share the extra height. Click a lesson card to open the picker and change that lesson. Choosing another lesson replaces the one that was clicked. Right-click a module that already has a lesson and choose **Tilføj lektion** to add another lesson in that module without removing the ones already there. The student keeps both, and their name is listed on each of those lessons in Ugeskema. Right-click one of those cards and choose **Fjern denne lektion** to remove only that lesson. The others in the module stay. **Lektioner** lists the module's lessons in their saved order. **Særlig lektion** edits the private lesson. **Hvil** adds a lesson named Hvil in that module on this timetable only, not on Ugeskema. The description can be empty. Clicking a lesson the student already has removes only that lesson. **Ryd felt** clears every lesson in the cell except an obligatory one, which stays. **Fjern fra skema** does the same for the focused cell. The same dialog can save a **bemærkning** for each chosen lesson, shown only on this timetable, and a **særlig lektion** beside the shared lessons. An obligatory lesson is shown on every student's timetable and cannot be removed there. The timetable has no lesson sidebar and no drag-and-drop. If the module has no offered lessons, the picker says to add them on Ugeskema; a særlig lektion can still be saved.

## Saves

Mutations go through `mutate` in `app/actions.ts`. `action-plan` writes one weekday's morning fields (`day`, `morning_meeting`, `pickup`, `pickup_custom`, `assembly`, `kitchen`, `notes`). `notes` is the general note under the day. Leave `notes` out of the request to keep the stored note. An empty `notes` clears it. `pickup_custom=1` keeps the typed Hentning. Otherwise Hentning is filled from the pickup board and the stored pickup text is cleared. `action-plan-note` writes the note for one generated lesson in one half (`day`, `section` `morning` or `afternoon`, `lesson_id`, `note`). An empty note removes it when that lesson has no teacher override. `action-plan-teacher` sets the underviser shown on the action plan for that lesson. `revert=yes` uses the timetable teacher again. The timetable itself is unchanged. `action-plan-reset` clears one weekday's morning fields, general note, lesson notes, and teacher changes. Custom rows stay. `action-plan-row` creates or updates a custom row (`id`, `day`, `section`, `name`, `teacher`, `note`, `position`). `delete-action-plan-row` removes that row. Deleting a department removes its action plans with the rest of its schedules. `teacher` creates or renames a teacher (`name`, optional `note`). `delete-teacher` removes that teacher and clears any weekday they were driving. `pickup-driver` sets `teacher_id` for one `day` (`0` Monday through `4` Friday). An empty `teacher_id` clears the driver. `pickup-student` adds `student_id` on that day. `remove=yes` takes that student off the day. `taxi` creates or updates one student's taxi firm (`id`, `student_id`, `firm`). An empty firm is refused. A second row for the same student is refused. A firm that already exists in the department, ignoring capitals, keeps the stored spelling. `delete-taxi` removes that row. Deleting a student removes their taxi row. `slot-lesson` offers a lesson in a module (`row_id`, `day`, `lesson_id`). `move-slot-lesson` moves that offer to another module (`source_row_id`, `source_day`, `row_id`, `day`, `lesson_id`) and moves the students in it. A student who already has another lesson in the target keeps both. The moved lesson is placed at the bottom of the target module. `reorder-slot-lessons` sets the order inside one module (`row_id`, `day`, `order`). `order` is a JSON array of every lesson id in that module, top to bottom. `delete-slot-lesson` removes that offer. If students are assigned, it requires `confirmed=yes` and then deletes those assignments. Assignment writes send `student_id`, `row_id`, `day`, `lesson_id`, and the student's `revision`. The lesson must already be offered in that module. Adding a lesson leaves the student's other lessons in that module. `remove_one=yes` removes only that lesson. An empty `lesson_id` clears the cell, including a særlig lektion and a hvil, and leaves the offer in place. `student-rest` saves a hvil named Hvil in that cell. The description can be empty. `remove=yes` removes only that hvil. `source_lesson_id` removes only that lesson from the source module when the student is moved. `assignment-note` sets `note` on one of the student's lessons in that module. Send `lesson_id` when they have more than one. An empty note falls back to the module description. `slot-teacher` sets `teacher`, `location`, and `description` for one offered lesson. An empty value uses the lesson's own field. `student-lesson` saves a særlig lektion (`name`, `color`, `teacher`, `location`, `description`) beside any shared lessons in that cell. An empty `name` removes only the særlig lektion. A stale revision is rejected. The client updates the grid immediately and rolls it back if the save fails.

## MCP

`pnpm mcp` starts a local stdio server (`mcp/server.mjs`) for an agent such as Cursor. Project config is `.cursor/mcp.json`. The process reads `.env.local` and signs in as `HKI_MCP_EMAIL` / `HKI_MCP_PASSWORD`, or `ADMIN_EMAIL` / `ADMIN_PASSWORD` when those are unset. The account must already have changed its password. It can edit every department that account can edit, on the same database as the app. It does not create a browser session and does not manage user accounts.

Names resolve to ids. A department can be omitted when the account has only one. A day is `0`–`4` or a weekday name. A time row is an id, `08:00`, `08:00-08:45`, or a break label. A student or lesson is an id or a name.

| Tool                                           | What it does                                                                                                                                                                                                                                                       |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `list_departments`                             | The signed-in account and its departments.                                                                                                                                                                                                                         |
| `get_schedule`                                 | Rows, lessons, students, and each offering with its students.                                                                                                                                                                                                      |
| `get_student_schedule`                         | One student's week, including breaks, private lessons, and the description on that timetable.                                                                                                                                                                      |
| `schedule_statistics`                          | Coverage, empty offerings, unused lessons, students in more than one lesson in one module, and load per student, lesson, and teacher. An ignored overlap stays out until that module changes. Private lessons count toward that student's load. Obligatory lessons do not count toward seats, coverage, or load. |
| `upsert_student` / `delete_student`            | Create, rename, or delete a student. Deleting also removes that student's assignments and pickup-board rows.                                                                                                                                                        |
| `list_teachers` / `upsert_teacher` / `delete_teacher` | Teachers for the pickup board, separate from user accounts. Deleting a driver clears that weekday. An omitted note on update stays; an empty note clears it.                                                                                                  |
| `get_pickup`                                   | Monday–Friday board: one driving teacher per day, then the students to pick up.                                                                                                                                                                                    |
| `set_pickup_driver`                            | Set or clear the teacher who drives on one weekday. An empty teacher clears the day.                                                                                                                                                                               |
| `set_pickup_student`                           | Add a student to a weekday, or remove them with `remove: true`. Once per day.                                                                                                                                                                                      |
| `upsert_lesson` / `delete_lesson`              | Lesson library. Deleting removes offerings and assignments.                                                                                                                                                                                                        |
| `apply_standard_times`                         | Default rows, only when the department has none.                                                                                                                                                                                                                   |
| `upsert_time_row` / `delete_time_row`          | One time row. `kind` is `lesson` or `admin`. Times may overlap other rows. End must be after start.                                                                                                                                                               |
| `offer_lesson` / `remove_offer` / `move_offer` | Offer a lesson in a module, take it off (`confirm: true` when students are assigned), or move it with its students. A new or moved lesson goes to the bottom of the module.                                                                                       |
| `reorder_offers`                               | Set the order of every lesson in one module. `lessons` is the full list, top to bottom. `get_schedule` and a student's timetable follow that order.                                                                                                               |
| `set_slot_teacher`                             | Teacher, location, and description for one module. An empty string clears that override. Omitted location or description stays unchanged.                                                                                                                          |
| `assign_student`                               | Add or clear one student in one module. Another lesson there stays. `from_row` and `from_day` move them off the source module; `from_lesson` removes only that lesson. Already being in the target lesson changes nothing. Clearing also removes a private lesson. |
| `set_assignment_note`                          | Description for one student in one module. An empty string uses the lesson description again. Ugeskema is unchanged.                                                                                                                                               |
| `set_student_lesson`                           | Private lesson for one student in one module. It can sit beside shared lessons. An empty name removes it. It does not appear on Ugeskema.                                                                                                                          |

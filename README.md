# Tempo: a time tracker

Track what you work on, per project, and see where your time went. Tempo runs as a website (on Vercel), so there's nothing to install.

**What makes it different:** if you work on a project several times in one day, Tempo shows **one row with the day's total** for that project instead of a long list of separate sessions. Click the row to see the sessions behind it.

## Features

### Tracking time
- **One-click timer** with a form for project, project code, activity notes, type of work and billable yes/no.
- **Start earlier than now** if you forgot to press play, or log a finished session by typing the start and end time or the hours.
- **Add time later** for work you forgot to track; edit or delete any session.
- **Formatted activity notes**: bold, bullet lists, numbered lists and checkboxes.
- **Types of work**: Office work, Fieldwork, Travel, Meeting, Admin, Training, Leave and Other. You can rename, recolor, add or remove them.
- **Forgot-to-stop reminder** when a timer runs longer than a limit you choose (10 hours by default).
- **Timesheet** page: one row per project per day; click a row to see every session in full.
- **Daily summary** on each row, in IBM Plex Sans Condensed SemiBold: a green "DONE" line and an amber "STILL ON" line listing that day's tasks in the order you worked on them, built with no AI. Rows without tasks show your notes.
- **No gaps between sessions**: a new session starts exactly where the last one ended (if that was in the last 10 minutes), so switching tasks doesn't lose a minute each time.

### Tasks
- **Daily task board** with three columns: To Do, Ongoing and Done. Use the arrows to move between days.
- **Task name in your notes**: picking a task puts its name in bold at the top of the Activity, so it shows on the Timesheet and in reports.
- **History by date**: when you start or edit a task you worked on before, the entry box shows your earlier notes for it, grouped by day.
- **Time to finish**: Done cards show the total time logged on the task in work days, where one day is your hours per day from Settings (8 by default). For example 13h shows as "1 day 5h (13h)".
- **Drag and drop** cards between To Do, Ongoing and Done (on a computer).
- **Add a task to any column**, so you can also note things that are already under way or already finished. For Ongoing or Done you can type the hours worked, and they're saved to the Timesheet too. Long task names wrap so you can read them in full.
- **Turn any session into a task**: in the entry box, pick "New task from this activity" under Task.
- **Start a task with ▶**: it opens the same box as the Timesheet with the project and task filled in.
- **Linked to your time**: logging time on a task moves it to Ongoing; when you stop, choose "Still ongoing" or "Done".
  A ✓ on a task tag in the Timesheet also marks it done.
- **Carry-over**: unfinished tasks show up in To Do on the following days with an "Ongoing since" tag. Done tasks stay on the day you finished them.
- Each person has their own private board.

### Discussion
- **Meeting notes and scratch notes** as cards in two columns, like the Tasks board. Notes aren't linked to your hours; each card shows the date and time it happened, the project and who was there.
- **Click a card** to open it out and read everything (checkboxes can be ticked right there). **Edit** opens the note in a side panel, laid out like a Notion page.
- **Notion-style writing**: type **/** at the start of a line for headings, bullet or numbered lists, to-do checkboxes, quotes and dividers, or use the toolbar. Bold with Ctrl + B.
- **Properties**: type, date and time, project, people, plus your own (e.g. Location).
- **Customize** each card from its ⋯ menu: pin to top, duplicate, move to the other column, change its color, or delete it. You can also drag cards between the columns.
- **Filters and search**: all, this week, this month, pinned, a project, and a search box.

### Search
- **Search everything you logged**: activity notes, task names, project names and codes, and types of work. Open it with the Search button in the sidebar (the magnifier at the top on a phone) or Ctrl + K.
- Every word you type has to match, in any order and any case. Matches are highlighted, newest first.
- **Filters**: any time, this month, last 3 months, or your own dates, and one project. The total hours of the matches show at the top.
- Click a session to open its edit box, or a task to jump to it on the Tasks page.

### Calendar
- **Day view**: your sessions as blocks on an hour grid; drag across an empty spot to add time (snaps to 15 minutes).
- **Week view**: a timesheet with projects down the side and Mon–Sun across. Double-click a cell or press **Edit hours** to change the time, and see expected hours for the week.
- **Month view**: each day's total and projects at a glance.
- **Weekends and holidays** are shaded and named.

### Dashboard
- Periods: **This week, Pick a week, Last 7 days, This month, Pick a month**, plus **All projects** to rank every project you have ever tracked.
- **Projects by hours**: every project you worked on in the period, ranked as bars with hours, share and days worked.
- Hours per day by project, project split, a type-of-work heatmap, and daily totals.

### Reports
- **Activity report** for a day, a week or any dates, for all projects or one.
- Summary by project, then a day-by-day log of what you worked on, with the full activity notes.
- **Save as PDF / Print** or **Copy as text** for an email.
- Options: editable "Prepared by" name, start and end times, hours as decimals, short or hidden notes, and signature lines.

### Projects
- Name, color, project code, client and billable default; archive or delete.
- This week's and all-time totals.

### Work week and holidays
- Choose your work days (Mon–Fri by default) and normal hours per day.
- **US federal holidays**, worked out every year on the days they are observed. Untick any your employer doesn't give off; Columbus Day and Veterans Day start unticked.
- Add your own days off, like company holidays or vacation.
- Expected hours in the Week view and reports leave out weekends and holidays.

### Look and feel
- **Light and dark mode**, or match your computer; the sun/moon button switches quickly.
- **Accent color**: 8 presets or any custom color.
- Works on phones as well as computers.

### Accounts and storage
- **Online accounts** with username and password; your time syncs between office, home and phone.
- **Admin tools**: add people, reset passwords, make someone admin, or remove an account. Each person only sees their own time.
- **Or keep data in a folder** on your computer (OneDrive, Google Drive or Dropbox work too); nothing goes to the server.
- **Safe with two windows open**: changes from both are combined instead of one overwriting the other.
- **Automatic daily backups** (newest 14 kept) and download/restore of a JSON backup.

### Import and export
- **Import** CSV files from Toggl Track, Jibble, Clockify, or a spreadsheet; duplicates are skipped.
- **Export** daily totals to CSV (opens in Excel or Google Sheets) with project codes, billable hours and types of work.

## Getting started

- **Put it online:** follow [DEPLOY.md](DEPLOY.md), a click-by-click guide using free GitHub, Vercel and Upstash accounts.
- **Setup details, logins, storage and how it works:** see [docs/GUIDE.md](docs/GUIDE.md).

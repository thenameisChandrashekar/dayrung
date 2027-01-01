# Ladder

Plan your day, week and month, keep your habits, and climb toward your goals.
Tasks are sticky notes, each day is a rung, and your goals are at the top.

**Live app:** https://thenameischandrashekar.github.io/dayrung/

## What it does

- **Sticky notes:** every task is a note. Pick its colour, and pin the important ones.
- **Day:** a board of notes beside an hour-by-hour ladder. Click a rung to add a task, or drag a task to the time you want.
- **Week and month:** list what you want done in that period, then move each item onto a day.
- **Quick add:** type `Gym tomorrow 7am for 45 min`, `Pay rent 5 jan`, `Team sync every tuesday 10am` or `Finish report this week`. Add `!` for important.
- **Repeating tasks:** every day, weekday, week or month.
- **Unfinished work:** move it all to the current day, week or month in one click.
- **Sections:** Work, Personal and Don't miss. Items are sorted by their words, and can be moved. Add `#work` or `#personal` when typing.
- **Don't miss:** medicines and bills stay at the top of the day with their times, and can be added to Google Calendar for a phone reminder.
- **Goal plans:** choose days, a time and an end date, and each day gets something small to do.
- **Ready-made:** 12 categories of habits, tasks and goals with pictures. Tap to add, or write your own and it gets a fitting picture.
- **Streaks:** days in a row, medals, daily and six-month charts, and how well each habit is kept.
- **Habits:** choose the days, tick them off, and see streaks and the last 12 weeks.
- **Goals:** break a goal into steps. Every finished step lights a rung.
- **Celebrations:** finished notes turn green with a stamp and confetti, and clearing the day gets a full-screen moment. Tone it down or add a chime in **Settings**.
- **Works offline** once opened, and can be installed on a phone or computer. Light and dark themes.

## Where your data lives

Notes are always saved in your browser first, so the app works offline.
Logging in with an email (or Google) also saves them to your account,
and logging in with the same email on any device brings them back. Changes made on two devices are combined.
You can also download and restore a backup file from **Settings**.

## Using your own Firebase project

The live app uses the Firebase project `ladder-9a260`. To run a copy with its own accounts:

1. Create a Firebase project on the free Spark plan and add a web app to it.
2. In **Authentication**, turn on **Google** and **Email/Password**, and add `thenameischandrashekar.github.io` to the authorised domains.
3. Create a **Firestore** database and publish the rules in `firestore.rules`.
4. In **Google Cloud > Google Auth Platform > Clients**, open the web client and add the app's exact address as an authorised redirect URI.
5. Put the web app's settings and that client's ID in `js/firebase-config.js`.

## Run it locally

There are no dependencies and no build step.

```sh
npm start   # http://localhost:8080 (needs Python 3)
npm test    # needs Node 20 or later
```

## Code

| File | Purpose |
| --- | --- |
| `js/dates.js` | Calendar maths and formatting |
| `js/parse.js` | Turns quick-add text into a task |
| `js/store.js` | Data, rules, saving |
| `js/merge.js` | Combines changes from several devices |
| `js/cloud.js` | Sign-in and backup to Firebase |
| `js/vendor/firebase.js` | Firebase 13.5.1 (Apache-2.0), auth and Firestore Lite only |
| `js/library.js` | Ready-made items, and matching words to pictures |
| `js/icons.js` | Pictures: Phosphor Icons, duotone (MIT) |
| `js/app.js` | Screens and interaction |
| `sw.js` | Offline support |

GitHub Pages serves the `main` branch, so pushing to `main` publishes the app.

Fonts: Bricolage Grotesque, Instrument Sans and Kalam, all under the SIL Open Font License (see `fonts/`).

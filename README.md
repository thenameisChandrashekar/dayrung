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
- **Habits:** choose the days, tick them off, and see streaks and the last 12 weeks.
- **Goals:** break a goal into steps. Every finished step lights a rung.
- **Works offline** once opened, and can be installed on a phone or computer. Light and dark themes.

## Where your data lives

Everything is stored in your own browser (`localStorage`). There is no account or server, and nothing is uploaded.
It also means plans **do not sync between devices**, and clearing site data erases them.
Use **Settings and backup** to download a backup or restore one on another device.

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
| `js/app.js` | Screens and interaction |
| `sw.js` | Offline support |

GitHub Pages serves the `main` branch, so pushing to `main` publishes the app.

Fonts: Bricolage Grotesque, Instrument Sans and Kalam, all under the SIL Open Font License (see `fonts/`).

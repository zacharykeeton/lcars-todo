# LCARS todo

Zach's day planner: a timeline of today's tasks, projects with backlogs, recurring routines, due dates and an auto-scheduler, in a Star Trek LCARS look. It runs only locally, from `npm run dev:lan`, and he uses it for real work on desktop and on his phone (Firefox on Android) over home Wi-Fi.

No build step and no npm dependencies (the package is ES modules, `"type": "module"`). Node 24. React 18.3.1 and the Antonio font are copied into `vendor/`, so nothing loads from the internet.

## Files

- `index.html` is only the shell: fonts, page CSS, React, then `app/boot.js`.
- `app/view.html` is all the markup, as a template (dialect below). Nearly all styling is inline in it.
- `app/logic.js` assembles the logic class from layers in `app/logic/`. Each layer adds methods to the same object, so they share one `this` (state, props, refs) and call each other freely:

    | Layer | Holds |
    | --- | --- |
    | `core.js` | fields and state, load and save, undo, start-up |
    | `schedule.js` | what is on which day (`dayList`), every change to tasks and projects, text import |
    | `fx.js` | hand-made animations |
    | `drag.js` | dragging in the day view |
    | `auto.js` | the auto-scheduler and its time windows |
    | `weekspan.js` | week, work-week and span views |
    | `panels.js` | editor, log, the "unscheduled" indicator |
    | `view.js` | `renderVals()`: every value the template shows |

- `app/lib/` holds pure functions with no `this`: `dates.js` (imported as `cal`: dates, recurrence, formatting), `dayplan.js` (a day's list arithmetic), `entry.js` (parsing typed task lines), `palette.js`.
- The template has no logic of its own: to change what is shown, change `renderVals()`; to change how it looks, change `view.html`.
- `app/runtime.js` renders the template with React. `app/store.js` loads and saves the shared data. `app/settings.js` holds the options the design exposed as tweaks (palette, pixels per minute, snap…).
- `dev.mjs` is the server. `tools/todo.mjs` is the task CLI (below). `tools/headless.mjs` runs the logic class in Node without a browser, for the CLI and the tests. `tools/import-export.mjs` loads an export from the design prototype.
- `test/` has the tests (`node --test`): the pure modules, the logic class run headlessly, and a check that every name the template reads is provided.
- `design/` is the original design-tool export, kept for reference. The app was ported from `Timeline Focus v5 LCARS Mobile.dc.html` (the first commit shows how); `design/CLAUDE.md` is its style guide. `design_data/` is Zach's export from the prototype (real tasks) and the guide that describes the data.

## Servers

| | Port | Data | Start |
| --- | --- | --- | --- |
| Real app | 5190 | `data/state.json` | `npm run dev:lan` (phone: `http://<this PC's LAN address>:5190/`, printed at start) |
| Demo | 5191 | `data/demo/state.json` | `npm run demo` |
| Original design | 5192 | that page's own localStorage | `npm run design` |

- **5190 is Zach's real list.** It runs in the emerald shell session `lcars-dev`. Don't start a second one, and test on demo, never on 5190.
- Edits to `index.html`, `app/` or `vendor/` reload every open page by themselves. Restart a server only after changing `dev.mjs`.
- `data/` and `design_data/` are never served and never committed.
- Reset the demo to a copy of the export: `node tools/import-export.mjs design_data/lcars-todo-export.json --demo --replace`.

## Data and sync

- `state.json` is `{ rev, savedAt, data, autoCfg, ui }`. `data` is `{ projects, tasks, days, skips, hideDone, showDoneProj, autoDel }` in the prototype's own shape; `design_data/IMPORT-GUIDE.md` documents every field. Times are minutes since local midnight; a day's items are sequential, each placed by `gap` after the one before, or at `at` when `pin` is set (`layout()` in `logic.js`).
- Nothing derived is stored. Recurring tasks appear on a day through `dayList()` unless that day has a stored item or a skip.
- Every save sends the `rev` it was based on. A stale one gets HTTP 409 and the page takes the server's copy, dropping its own last change. The server announces each save on `/__events`, so the other device follows without a reload. A `state.json` written on disk is announced too.
- Undo and redo (Ctrl+Z / Ctrl+Y) are per page and are cleared when another device's change arrives.
- View preferences (view, focused project, panel width…) are per device, in `localStorage` under `tf-v4-*`. `ui` in `state.json` only gives a new device its first values.
- The first save of each day copies the previous file to `data/backups/state-YYYY-MM-DD.json`.
- Never write `data/state.json` by hand while pages are open unless you raise `rev`; go through `PUT /api/state` or the import tool.

## Template dialect (`app/view.html`)

- `{{ a.b }}` reads a value from `renderVals()`. Only paths, `===`/`!==`, a leading `!` and literals: no calls, no arithmetic. Compute anything else in `renderVals()`.
- `<sc-if value="{{ x }}">` shows its children when truthy. `<sc-for list="{{ xs }}" as="x">` repeats them; `$index` is the position.
- `style="…"` is a CSS string and may contain holes. `style-hover`, `style-active` and `style-focus` are CSS for those states.
- Events are React's names with a hole that resolves to a function: `onClick="{{ p.open }}"`.
- `hint-*` attributes are leftovers from the design tool and are ignored.
- In the logic class, `setState` changes `this.state` immediately (unlike React), and `commit(patch)` is the `setState` that also records undo and saves. Use `commit` for anything that changes projects, tasks, days or skips.

## Checking a change

- `npm run check` parses every script and runs the tests. Run it after any change to `app/` or `tools/`.
- When you change a rule in `app/lib/` or a state-level method (ticking, moving, importing, auto-scheduling), add or update a test in `test/`. `test/logic.test.mjs` shows the pattern: build a small list, call the method, look at what would be saved.
- Drive the demo in an emerald browser pane: `emmer browser open localhost:5191 --profile lcars-demo`, then `emmer browser viewport 390x844` for the phone layout (under 600 px wide) and `1440x900` for desktop. Several panes may be open on the tab, so pass `--pane <id>`. Close the pane and stop the demo server when done.
- `emmer browser events` shows console errors. `emmer browser screenshot` has timed out on this machine; when it does, measure through the DOM with `eval` instead of retrying. `eval` takes at most 64 KB in or out.
- The app calls `window.confirm`/`prompt` for a few destructive actions (deleting a project, for one). A dialog blocks the pane, so don't click those from automation.
- Check phone and desktop widths both: they are different layouts from the same template (`phone` and `wide` in `renderVals()`).
- **5190 serves the working folder live**, so a half-finished edit to `app/` reaches Zach's phone at once. For anything bigger than a one-line fix, work in a git worktree (`git worktree add ../LCARS_todo-wt -b <branch>`), run `npm run demo` there (import the export with `--demo` first; `data/` is not in git), and merge when it checks out.

## Entering tasks by conversation

When Zach says what to add, move or tick, use `tools/todo.mjs` against the real server (5190). It runs the app's own logic on the data and saves through the API, so open pages on his devices update by themselves. Run `node tools/todo.mjs` with no arguments for the full usage.

1. Look first: `day [date]` shows a day with item and task ids; `find <text>` finds a task; `projects` lists project ids; `backlog [project]` lists open tasks not yet on a day.
2. Add with `add --project <id or name> <file | - | one line>`, one task per line in the app's import format (`format` prints it): `Call Sam 1h tomorrow 14:30 | notes`. No date and no time means backlog; a date alone goes after that day's last item; a time alone means today. Write several lines to a scratchpad file rather than fight shell quoting. Add `--dry-run` first when unsure.
3. `schedule <taskId> <date> [time]`, `unschedule <itemId> [date]`, `done <taskId | itemId> [date]`, `patch <taskId> <json | @file>` and `remove <taskId>` change existing tasks.
4. Tell him what went in and where it landed (the command prints it).

- A word at the end of a title that reads as a date, time or duration is taken as one: "Plan today" becomes "Plan", dated today. Reword the title or check the printed result.
- Reuse the project he names; if a name matches several, the command lists them. Don't create projects from the CLI (it cannot); ask him to add one in the app.
- Never edit `data/state.json` by hand for this.
- `--demo` targets the demo list instead, for trying things out.

## Look and feel

Follow `design/CLAUDE.md` (palette, type scale, one-sided rounding, spacing, mobile touch sizes). In short: black ground, Antonio only, uppercase, text on a coloured fill is always black, shapes round on one side, project colours come from `pc(id)` and never a hard-coded hex.

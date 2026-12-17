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
    | `panels.js` | editor, finished tasks ("Done"), the "unscheduled" indicator |
    | `logbook.js` | the captain's log: writing entries, filing them, answers, own codes |
    | `calendar.js` | Outlook's events on the day's list, their sheet and panel |
    | `view.js` | `renderVals()`: every value the template shows |

- `app/lib/` holds pure functions with no `this`: `dates.js` (imported as `cal`: dates, recurrence, formatting), `dayplan.js` (a day's list arithmetic), `entry.js` (parsing typed task lines), `logbook.js` (log codes, where an entry stands, combining two devices' entries), `calendar.js` (imported as `oc`: which event is which item), `palette.js`.
- The template has no logic of its own: to change what is shown, change `renderVals()`; to change how it looks, change `view.html`.
- `app/runtime.js` renders the template with React. `app/store.js` loads and saves the shared data. `app/settings.js` holds the options the design exposed as tweaks (palette, pixels per minute, snap…).
- `dev.mjs` is the server. `tools/todo.mjs` is the task CLI (below). `tools/headless.mjs` runs the logic class in Node without a browser, for the CLI and the tests. `tools/outlook-calendar.mjs` reads Outlook. `tools/import-export.mjs` loads an export from the design prototype.
- `test/` has the tests (`node --test`): the pure modules, the logic class run headlessly, and a check that every name the template reads is provided.
- `design/` (the original design-tool export the app was ported from) and `design_data/` (Zach's export from the prototype, real tasks, plus `IMPORT-GUIDE.md` describing the data) exist only on his machine; neither is in the repository.

## Servers

| | Port | Data | Start |
| --- | --- | --- | --- |
| Real app | 5190 | `data/state.json` | `npm run dev:lan` (phone: `http://<this PC's LAN address>:5190/`, printed at start) |
| Demo | 5291 | `data/demo/state.json` | `npm run demo` |
| Original design | 5192 | that page's own localStorage | `npm run design` (needs the local `design/` folder) |

- **5190 is Zach's real list.** It runs in the emerald shell session `lcars-dev`. Don't start a second one, and test on demo, never on 5190.
- Edits to `index.html`, `app/` or `vendor/` reload every open page by themselves. Restart a server only after changing `dev.mjs`.
- The demo shows a red "Demo" tag at the top (`store.isDemo()`); he has mistaken one for the other before.
- `data/`, `design_data/` and `design/` are never served and never committed. The repository is public (github.com/zacharykeeton/lcars-todo): no real task text in code, tests, comments or commit messages.
- Reset the demo to a copy of the export: `node tools/import-export.mjs design_data/lcars-todo-export.json --demo --replace`.

## Data and sync

- `state.json` is `{ rev, savedAt, data, autoCfg, ui }`. `data` is `{ projects, tasks, days, skips, hideDone, showDoneProj, autoDel }` in the prototype's own shape, plus `log` and `logCodes` for the captain's log and `cal` for the Outlook calendar (sections below); `design_data/IMPORT-GUIDE.md` documents every field. Times are minutes since local midnight; a day's items are sequential, each placed by `gap` after the one before, or at `at` when `pin` is set (`layout()` in `logic.js`).
- A completed project (`done`, with `doneAt` for the day) leaves the timeline from that day on: `dayList()` drops its open items and repeats, and keeps what was ticked. Change it through `flipDone()`.
- Nothing derived is stored. Recurring tasks appear on a day through `dayList()` unless that day has a stored item or a skip.
- Every save sends the `rev` it was based on. A stale one gets HTTP 409 and the page takes the server's copy, dropping its own last change. Log entries are the exception: the page's own are added to the server's copy and sent again, and until the server has them they are also in `localStorage` (`tf-v4-log-unsent`). The server announces each save on `/__events`, so the other device follows without a reload. A `state.json` written on disk is announced too.
- A new top-level field of `data` must be added to `persist()` in `core.js`, or the next save drops it; add it to `UNDO` there too if undo should restore it.
- Undo and redo (Ctrl+Z / Ctrl+Y) are per page and are cleared when another device's change arrives.
- View preferences (view, focused project, panel width…) are per device, in `localStorage` under `tf-v4-*`. `ui` in `state.json` only gives a new device its first values.
- The first save of each day copies the previous file to `data/backups/state-YYYY-MM-DD.json`.
- Never write `data/state.json` by hand while pages are open unless you raise `rev`; go through `PUT /api/state` or the import tool.

## Captain's log

Running notes through the day. On desktop it opens on either side, never both: the Log button over the projects list puts it there, next to the timeline (`state.panel`, per device); the one in the view tabs puts it in the timeline's place, next to the projects (`state.view === 'log'`, which is also how a phone shows it). The left panel also folds away (`panelShut`, per device; `panelFolded` says whether it applies); the rail's empty stretch then holds the buttons that open it. Ask `logSide` ('left', 'right' or null), not `view` or `panel`. The markup exists once, as `<sc-def name="log">` at the top of `view.html`. A code at the front says what a line is: `A` action, `Q` question, `I` idea, `D` divider; no code is a plain reference note.

- An entry is `{ id, day, min, code, text, pre?, who?, answer?, done?, doneAt?, task?, project?, asProj? }`, described at the top of `app/lib/logbook.js`. Filing one makes an ordinary task and stores its id in `task`, or makes the entry a project itself (`asProj`).
- Whether a filed entry is done is read from its task (`standing()`), never copied. `commit()` calls `relink()`, so deleting an unfinished task puts its entry back under "To file".
- Codes of Zach's own are data (`logCodes`), never code: some are people's names, and this repository is public.
- `I` needs punctuation ("I: …") or the word "Idea", because "I think" starts ordinary notes. A bare `A` counts, so "A good meeting" is misread; `pre` keeps the cut-off "A " so that changing the entry to a note restores it.
- Next to the timeline the log follows it to past days only (`logDay()`), and logging a note does not move the timeline off a coming day.
- An entry is dragged as the task it would become (`startLogDrag()`, `drag.entry`), through `drag.js`. Dropped on a project it is filed at that place; dropped on a day or time it opens the file sheet with that filled in (`dropEntry()`).
- One filter chip is lit at a time; tapping the lit one switches it off, and the log then shows every day's entries (`logFilter()` is 'all').
- A divider (`rule` in `BUILTIN`) is an entry like any other, drawn as a line across with its text in the middle. It marks off a meeting, so it has no filter chip and is never filed or dragged.
- A question without an answer asks for one when ticked, from wherever it is ticked (`askAnswer()`).

## Outlook calendar

Meetings appear on the timeline by themselves, so that he can plan around them. Read only: nothing is ever written to Outlook. Switched on in the Outlook panel (rail, or More on a phone).

- The server reads Outlook every 30 minutes from 6:00 to 21:00 while `cal.on` is set, and on "Sync now" (`POST /api/calendar/sync`): two weeks back, eight ahead. It drives classic Outlook unseen through PowerShell, which takes 5 to 35 seconds. The events go to `data/calendar.json`, not into `state.json`, so a sync never collides with a page's save; pages get them as `state.calendar`.
- `data.cal` holds only what he decided: links, titles of his own, ticks, how to show something. The shape and the rules are at the top of `app/lib/calendar.js`.
- `dayList()` is overridden in `app/logic/calendar.js` to add events. They carry `ev`; an event that is nobody's item has an id and a task starting `c-` and the project `cal`, which is not in `projects`. `dayplan.strip()` keeps those out of `days`, so always store a day through it.
- Outlook owns the time of anything with `ev`: no dragging, pinning or moving.
- An item linked to a repeating meeting appears only when that meeting does. Linked to a one-off (a hold put in by hand), it keeps its own rule and only takes the hold's time when they are within 90 minutes.
- `names` holds titles of his own for events. They stay here: never write one to Outlook, the repository or a commit message.
- An all-day "out of office" hides work routines but not meetings, which he may still have to move or decline. Tentative meetings are outlines (`faintEvents()`) and take no time.

## Template dialect (`app/view.html`)

- `{{ a.b }}` reads a value from `renderVals()`. Only paths, `===`/`!==`, a leading `!` and literals: no calls, no arithmetic. Compute anything else in `renderVals()`.
- `<sc-if value="{{ x }}">` shows its children when truthy. `<sc-for list="{{ xs }}" as="x">` repeats them; `$index` is the position.
- `<sc-def name="x">` at the top of the file holds markup used in more than one place; `<sc-use name="x"></sc-use>` renders it there.
- `style="…"` is a CSS string and may contain holes. `style-hover`, `style-active` and `style-focus` are CSS for those states.
- Events are React's names with a hole that resolves to a function: `onClick="{{ p.open }}"`.
- `hint-*` attributes are leftovers from the design tool and are ignored.
- In the logic class, `setState` changes `this.state` immediately (unlike React), and `commit(patch)` is the `setState` that also records undo and saves. Use `commit` for anything that changes projects, tasks, days or skips.

## Checking a change

- `npm run check` parses every script and runs the tests. Run it after any change to `app/` or `tools/`.
- When you change a rule in `app/lib/` or a state-level method (ticking, moving, importing, auto-scheduling), add or update a test in `test/`. `test/logic.test.mjs` shows the pattern: build a small list, call the method, look at what would be saved.
- Drive the demo in an emerald browser pane: `emmer browser open localhost:5291 --profile lcars-demo`, then `emmer browser viewport 390x844` for the phone layout (under 600 px wide) and `1440x900` for desktop. Several panes may be open on the tab, so pass `--pane <id>`. Close the pane and stop the demo server when done.
- `emmer browser events` shows console errors. `emmer browser screenshot` has timed out on this machine; when it does, measure through the DOM with `eval` instead of retrying. `eval` takes at most 64 KB in or out.
- The app calls `window.confirm`/`prompt` for a few destructive actions (deleting a project, for one). A dialog blocks the pane, so don't click those from automation.
- Check phone and desktop widths both: they are different layouts from the same template (`phone` and `wide` in `renderVals()`).
- **5190 serves the working folder live**, so a half-finished edit to `app/` reaches Zach's phone at once. For anything bigger than a one-line fix, work in a git worktree (`git worktree add ../LCARS_todo-wt -b <branch>`), run `npm run demo` there (import the export with `--demo` first; `data/` is not in git), and merge when it checks out.

## Entering tasks by conversation

When Zach says what to add, move or tick, use `tools/todo.mjs` against the real server (5190). It runs the app's own logic on the data and saves through the API, so open pages on his devices update by themselves. Run `node tools/todo.mjs` with no arguments for the full usage.

1. Look first: `day [date]` shows a day with item and task ids; `find <text>` finds a task; `projects` lists project ids; `backlog [project]` lists open tasks not yet on a day.
2. Add with `add --project <id or name> <file | - | one line>`, one task per line in the app's import format (`format` prints it): `Call Sam 1h tomorrow 14:30 | notes`. No date and no time means backlog; a date alone goes after that day's last item; a time alone means today. Write several lines to a scratchpad file rather than fight shell quoting. Add `--dry-run` first when unsure.
3. `schedule <taskId> <date> [time]`, `unschedule <itemId> [date]`, `done <taskId | itemId> [date]`, `patch <taskId> <json | @file>` and `remove <taskId>` change existing tasks.
4. For the captain's log: `note <text | file | ->` adds entries, `log [date]` lists a day's, `log open` lists those still to file, `file <entryId> --project <p> [date] [time]` files one, `answer <entryId> <text>` answers a question. When he asks to have his log filed, propose a project for each entry and file after he agrees.
5. Tell him what went in and where it landed (the command prints it).

- A word at the end of a title that reads as a date, time or duration is taken as one: "Plan today" becomes "Plan", dated today. Reword the title or check the printed result.
- Reuse the project he names; if a name matches several, the command lists them. Don't create projects from the CLI (it cannot); ask him to add one in the app.
- Never edit `data/state.json` by hand for this.
- `--demo` targets the demo list instead, for trying things out. Both the demo server and the CLI default to port 5291 (5191 belongs to another of his projects). For another port, start the demo with `PORT` set and point the CLI at it with `LCARS_URL=http://localhost:<port>`.

## Look and feel

Black ground, Antonio only, uppercase; text on a coloured fill is always black; shapes round on one side; project colours come from `pc(id)`, never a hard-coded hex. The full guide, from the design:

Use only the values listed here; if something new is truly needed, add it here first. `app/view.html` is where they are applied.

### Palette
Ground
- `#000000` page / panels / menus
- `#111111` inputs, composer, task row fill
- `#1A1A1A` muted card · `#222222` cross-project drop hover · `#333333` empty track
- `#222233` button hover tint
- `#16162A` highlight surface (selected day column, top-3 projects block)
- `#33264A` drop target / highlight while dragging
- `#15151F` + `#2E2E44` border: quieted (non-focus) timeline block

Ink & accents
- `#FF9900` primary orange: titles, active tab, focus rings, time ticks
- `#FFCC99` peach: body text on black, stats
- `#9999CC` lavender: labels, secondary text, inactive tabs
- `#7777AA` / `#555577` dim lavender: minor marks, input borders, dashed placeholders
- `#99CCFF` sky: "now" line, import/auto actions, today marker
- `#FF9966` apricot: Due tray, Today, Kick-out, search label
- `#CC99CC` lilac: span nav, Recurring toggle, collapse
- `#CC6666` red: deadline, delete · `#CC4444` missed task
- `#FFFFFF` dragged-item outline only
- Text on any coloured fill is always `#000000`.

Project colours come from `PALS` / `pc(id)` (returns `{bg, border}`). Never hard-code a project colour.

### Type
Antonio only (system-ui only for notes textarea). Uppercase LCARS feel, letter-spacing .03–.08em.
- Hero title 52px/700 · compact title 28px/700 · panel title 22–24px
- Project name 18px/700 · task title 17px/400 (list), 16px/700 (timeline)
- Buttons 14–15px/600 · meta 13.5–15px/400 · labels 13px/400–500, .08em
- Minimum 11px (tiny span marks only)

### Shape — one-sided rounding
LCARS shapes round on ONE side; avoid four-corner rounded cards.
- Elbow buttons / menus / panels: `0 R R 0` (R = 13, 14, 16, 22 by height ≈ half-height)
- Left caps / swatches: `R 0 0 R` (swatch 16×22, `11px 0 0 11px`)
- Paired segmented buttons: left `13px 0 0 13px`, right `0 13px 13px 0`, middle `0`, 3px gap
- Timeline blocks: `0 999px 999px 0`
- Free pills/chips (toggles, Pin, Skip, time windows): `999px`
- Inputs: 5–6px · rail elbows 44px
- Grouped highlight blocks (top-3): square left, `14px` on right outer corners

### Spacing & sizing
- Gaps: 3 (segmented), 4–6 (tight rows), 8–10 (default), 18 (between projects), 26 (span lanes)
- Left rail: 170px; 72px when the header is compact (`railSlim`: label over count, 48px buttons)
- Heights: task row 30 · button 26/32 · menu item 32 · rail button 44 · chip 20–22
- Panel padding 16–22px; side panels border 1.5–2px in accent colour

### Patterns
- Section header: left cap + uppercase label + thick 6px rule in same colour + right-aligned count
- Menus: black, 2px orange border, `0 14px 14px 0`, stacked full-width elbow buttons in different accents
- Toggle chip: off = transparent + `#555577` border + lavender text; on = filled accent + black text
- Hover: `filter:brightness(1.15)` on filled buttons; `#222233` bg + orange text on ghost buttons
- Dashed `#555577` borders = add/placeholder; dashed orange = live drop zone

### Mobile (viewport < 600px)
- No rail or elbows. Header = one 44px row (Today cap · 28px title · More cap) + 7-day strip (48px cells) + 10px rule.
- Timeline fills the screen; bottom bar (48px, 3px gaps): Projects `24px 0 0 24px` · Due · + Task `0 24px 24px 0`.
- Projects = bottom sheet: black, 2px lavender top edge, `0 22px 0 0`; stops below the day strip so the strip stays a drop target.
- Touch heights: task row 44 · menu/More item 44 (`0 22px 22px 0`) · search 40 · project header 32 · colour swatch 32.
- Touch drag: hold ~320ms to pick up; a plain swipe scrolls; a tap opens the editor. Every drag action also has a tap path (editor → Today / Tomorrow / date).
- Project menu and task editor open as full-width sheets; use `style-active` instead of hover for press feedback.

# LCARS todo

Zach's day planner: a timeline of today's tasks, projects with backlogs, recurring routines, due dates and an auto-scheduler, in a Star Trek LCARS look. It runs only locally, from `npm run dev:lan`, and he uses it for real work on desktop and on his phone (Firefox on Android) over home Wi-Fi.

No build step and no npm dependencies. Node 24. React 18.3.1 and the Antonio font are copied into `vendor/`, so nothing loads from the internet.

## Files

- `index.html` is only the shell: fonts, page CSS, React, then `app/boot.js`.
- `app/view.html` is all the markup, as a template (dialect below). Nearly all styling is inline in it.
- `app/logic.js` is one class holding the state, the scheduling rules, the drag handling and `renderVals()`, which computes every value the template shows. The template has no logic of its own: to change what is shown, change `renderVals()`; to change how it looks, change `view.html`.
- `app/runtime.js` renders the template with React. `app/store.js` loads and saves the shared data. `app/settings.js` holds the options the design exposed as tweaks (palette, pixels per minute, snap…).
- `dev.mjs` is the server. `tools/import-export.mjs` loads an export from the design prototype. `tools/extract-design.mjs` is how `view.html`, `logic.js`, `base.css` and `settings.js` were first made from the design; it overwrites them, so don't run it on a changed app.
- `design/` is the original design-tool export, kept for reference. The app was ported from `Timeline Focus v5 LCARS Mobile.dc.html`; `design/CLAUDE.md` is its style guide. `design_data/` is Zach's export from the prototype (real tasks) and the guide that describes the data.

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

- Syntax: `node --check` works on `dev.mjs` and the tools; for files in `app/`, copy to a `.mjs` name in the scratchpad first.
- Drive the demo in an emerald browser pane: `emmer browser open localhost:5191 --profile lcars-demo`, then `emmer browser viewport 390x844` for the phone layout (under 600 px wide) and `1440x900` for desktop. Close the pane and stop the demo server when done.
- `emmer browser events` shows console errors. `emmer browser screenshot` has timed out on this machine; when it does, measure through the DOM with `eval` instead of retrying. `eval` takes at most 64 KB in or out.
- The app calls `window.confirm`/`prompt` for a few destructive actions (deleting a project, for one). A dialog blocks the pane, so don't click those from automation.
- Check phone and desktop widths both: they are different layouts from the same template (`phone` and `wide` in `renderVals()`).

## Look and feel

Follow `design/CLAUDE.md` (palette, type scale, one-sided rounding, spacing, mobile touch sizes). In short: black ground, Antonio only, uppercase, text on a coloured fill is always black, shapes round on one side, project colours come from `pc(id)` and never a hard-coded hex.

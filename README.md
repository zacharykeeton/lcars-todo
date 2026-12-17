# LCARS todo

A personal day planner in an LCARS-style look: a timeline of today's tasks, projects with backlogs, recurring routines, due dates, drag and drop, and an auto-scheduler. It runs locally in the browser, on desktop and on a phone, with one shared list kept by a small Node server.

No build step and no npm dependencies. Needs Node 24.

## Run it

```
npm run dev        # http://localhost:5190/, this computer only
npm run dev:lan    # also reachable from a phone on the same network
npm run demo       # a second copy on port 5291 with its own data
npm run check      # parse every script and run the tests
```

`dev:lan` has no login, so use it only on a network you trust.

The app starts on sample data. Your list is saved to `data/state.json` (not in this repository) on the first change, with one backup per day in `data/backups/`. Two devices with the page open stay in sync.

## Add tasks from a terminal

```
node tools/todo.mjs day tomorrow
node tools/todo.mjs add --project Personal "Call Sam 1h tomorrow 14:30 | bring the numbers"
```

Run `node tools/todo.mjs` with no arguments for every command.

## Captain's log

It takes running notes. Open it over the projects list to write next to the timeline, or from the view tabs to write next to the projects and drag entries onto them (on a phone, tap Log in the bottom bar). Start a line with `A` for an action or `Q` for a question (`Q @Dana who owns the key?` says who to ask); `I:` is an idea, `D` draws a divider with a label (`D Standup`), and anything else is a reference note. Actions and questions wait under "To file" until you put them in a project or tick them off, and ticking a question asks for its answer. You can add codes of your own.

## Outlook calendar

On Windows with classic Outlook installed, the Outlook panel can put your meetings on the timeline, pinned to their times. It only reads: nothing is sent to or changed in Outlook, and the events stay in `data/` on your PC. Meetings you already track as recurring tasks can be linked, so that the task follows the meeting when it moves or is canceled. Any event can have a title of your own here.

## How it is put together

- `app/view.html` is the markup, as a template; `app/logic.js` and `app/logic/` compute every value it shows; `app/lib/` holds the pure date, scheduling and parsing helpers; `app/runtime.js` renders the template with React.
- `dev.mjs` is the server. `test/` holds the tests.
- `CLAUDE.md` is the working guide for the codebase: the files, the data model, the template dialect and the style guide.

## Third-party files

`vendor/` holds React 18.3.1 (MIT, `vendor/react-LICENSE.txt`) and the Antonio typeface (SIL Open Font License 1.1, `vendor/antonio-OFL.txt`), copied in so the app loads nothing from the internet.

## License

MIT, see `LICENSE`.

This is a fan-made personal project, not affiliated with or endorsed by CBS Studios or Paramount. Star Trek and LCARS are their trademarks.

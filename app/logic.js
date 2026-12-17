// The app's logic class, assembled from layers. Each layer is a file in app/logic/ that adds methods on top of the
// one before; they share one `this` (state, props, refs), so a method in any layer can call a method in any other.
// Pure helpers with no `this` live in app/lib/ and have tests in test/.
//
//   core      fields and state, load/save (store.js), undo, start-up
//   schedule  what is on which day; every change to tasks and projects; text import
//   fx        hand-made animations
//   drag      dragging in the day view
//   auto      the auto-scheduler and its time windows
//   weekspan  week, work-week and span views
//   panels    editor, finished tasks, "unscheduled" indicator
//   logbook   the captain's log: writing entries, filing them as tasks or projects, answers
//   calendar  Outlook's events on the day's list, and what was decided about them
//   view      renderVals(): every value view.html shows
//
// Ported from a design-tool prototype; per-device view preferences stay in localStorage (tf-v4-* keys).
import { Core } from './logic/core.js';
import { Schedule } from './logic/schedule.js';
import { Fx } from './logic/fx.js';
import { Drag } from './logic/drag.js';
import { Auto } from './logic/auto.js';
import { WeekSpan } from './logic/weekspan.js';
import { Panels } from './logic/panels.js';
import { Logbook } from './logic/logbook.js';
import { Calendar } from './logic/calendar.js';
import { View } from './logic/view.js';

export class Component extends View(Calendar(Logbook(Panels(WeekSpan(Auto(Drag(Fx(Schedule(Core))))))))) {}

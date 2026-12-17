// The template has no compile step, so a misspelt {{ name }} just renders as nothing. This checks that every name
// app/view.html asks for is produced by renderVals() in at least one state of the app (most are only produced when
// their part of the screen is showing: span values in the span view, phone values on a phone, and so on).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() });
const { headless } = await import('../tools/headless.mjs');
const { settings } = await import('../app/settings.js');
const html = fs.readFileSync(new URL('../app/view.html', import.meta.url), 'utf8');

test('every name the template reads is provided by renderVals', async () => {
  const loopVars = new Set([...html.matchAll(/<sc-for[^>]*\bas="([^"]+)"/g)].map(m => m[1]).concat('$index'));
  const asked = new Set();
  for (const hole of html.matchAll(/\{\{([\s\S]+?)\}\}/g))
    for (const [, name] of hole[1].matchAll(/(?<![.\w$'"])([A-Za-z_$][\w$]*)/g))
      if (!['true', 'false', 'null', 'undefined'].includes(name) && !loopVars.has(name)) asked.add(name);

  const provided = new Set(Object.keys(settings));
  const calendar = { at: '2026-12-11T09:00:00Z', from: '2026-12-01', to: '2026-12-31', me: '', events: [{ id: 'e1', day: '2026-12-11', start: 600, dur: 30, title: 'Review', busy: 'busy', alone: false }] };
  const panels = [{}, { mini: true }, { auto: { scope: 'all' } }, { doneLog: true },
    { logFile: { id: 'l1', title: 'x', dur: 30, date: null, time: null, q: '', name: null } }, { answer: { id: 'l2', text: '' } }, { logCodesOn: true },
    { calPanel: true, calendar, cal: { on: true } }, { event: { id: 'e1', title: null, every: null, q: '' }, calendar, cal: { on: true } }];
  for (const view of ['day', 'week', 'wweek', 'span', 'log']) for (const width of [390, 700, 1440]) for (const panel of panels) {
    const { logic } = await headless();
    logic.state = { ...logic.state, ...panel, view, panel: view === 'log' ? 'log' : 'projects', wide: width >= 760 || width < 600, phone: width < 600 };
    for (const k of Object.keys(logic.renderVals())) provided.add(k);
  }
  assert.deepEqual([...asked].filter(n => !provided.has(n)), []);
  assert.ok(asked.size > 200); // the scan itself still finds the template's names
});

test('every sc-for and sc-if is closed', () => {
  for (const tag of ['sc-for', 'sc-if']) assert.equal((html.match(new RegExp('<' + tag + '[\\s>]', 'g')) || []).length, (html.match(new RegExp('</' + tag + '>', 'g')) || []).length, tag);
});

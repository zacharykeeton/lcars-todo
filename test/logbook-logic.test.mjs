// The captain's log in the logic class: writing, filing, ticking and answering, at the level of the saved data.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() }); // Friday
const { headless } = await import('../tools/headless.mjs');
const dayplan = await import('../app/lib/dayplan.js');
const FRI = '2026-12-11', SAT = '2026-12-12', MON = '2026-12-14';
const task = (id, title, dur, project, extra = {}) => ({ id, title, dur, project, repeat: null, dueBy: null, lastDone: null, done: false, ...extra });
const doc = () => ({ data: {
  projects: [{ id: 'work', name: 'Work stuff', color: 0 }, { id: 'home', name: 'Home', color: 1, wins: ['eve'], addBottom: true }],
  tasks: [task('spec', 'Write spec', 60, 'work'), task('kids', 'Kids to bed', 30, 'home', { repeat: { days: [1, 2, 3, 4, 5] } })],
  days: { [FRI]: [{ id: 'i1', task: 'spec', gap: 180, done: false }, { id: 'i2', task: 'kids', gap: 630, done: false }] }, // 10:00-11:00, 21:30-22:00
  skips: {}, hideDone: false, autoDel: 0 } });
const start = (logic, D, taskId) => { const l = logic.dayList(D); return dayplan.layout(l)[l.findIndex(i => i.task === taskId)]; };
const at = (logic, k = -1) => logic.state.log.at(k);

test('a list saved before the log existed opens with an empty one, and the log is saved with the rest', async () => {
  const { logic, saved } = await headless(doc());
  assert.deepEqual(logic.state.log, []);
  const [a, n] = logic.addLog('A send the sheet\nStandup moved');
  assert.deepEqual([a.day, a.min, a.code, a.text], [FRI, 570, 'A', 'send the sheet']);
  assert.deepEqual(saved().data.log.map(e => [e.code, e.text]), [['A', 'send the sheet'], ['', 'Standup moved']]);
  assert.equal(logic.logStanding(a), 'open'); assert.equal(logic.logStanding(n), 'note');
  logic.history(-1); assert.deepEqual(logic.state.log, []);
});

test('a divider sits among the day\'s entries, and is neither filed, filtered by nor dragged', async () => {
  const { logic } = await headless(doc());
  logic.addLog('D Standup\nA send the sheet\nBuild is green'); logic.setState({ view: 'log' });
  const rows = () => logic.renderVals().logDays.flatMap(g => g.rows);
  assert.deepEqual(rows().map(r => [r.text, r.rule, r.plain]), [['Standup', true, false], ['send the sheet', false, true], ['Build is green', false, true]]);
  assert.deepEqual([rows()[0].onDrag, rows()[0].canFile, rows()[0].canFileIn], [undefined, false, false]);
  assert.ok(!logic.renderVals().logChips.some(c => /Divider/.test(c.label)));
  rows()[0].open(); rows()[0].codes.find(c => c.label === 'Note').go(); // back to a plain note, as it was typed
  assert.deepEqual([at(logic, 0).code, at(logic, 0).text], ['', 'D Standup']);
});

test('switching off the lit chip shows every day, and logging a note keeps it that way', async () => {
  const d = doc(); d.data.log = [{ id: 'old', day: '2026-12-09', min: 600, code: '', text: 'Earlier note' }];
  const { logic } = await headless(d); logic.addLog('Q who owns the key?'); logic.setState({ view: 'log' });
  const texts = () => logic.renderVals().logDays.map(g => [g.head, ...g.rows.map(r => r.text)]), tap = k => logic.renderVals().logChips[k].go(), lit = () => logic.renderVals().logChips.filter(c => c.color === '#000000').length;
  assert.deepEqual(texts(), [[false, 'who owns the key?']]); assert.equal(lit(), 1);
  tap(0); assert.deepEqual(texts(), [[true, 'Earlier note'], [true, 'who owns the key?']]); assert.equal(lit(), 0);
  logic.setState({ logDraft: 'One more' }); logic.renderVals().sendLog();
  assert.deepEqual(texts().at(-1), [true, 'who owns the key?', 'One more']); assert.equal(texts().length, 2);
  tap(0); assert.equal(texts().length, 1); // on again: only the day
  tap(1); assert.deepEqual(texts(), [[true, 'who owns the key?']]); tap(1); assert.equal(texts().length, 2); // any chip
});

test('filing to the backlog, and to a day in a free slot inside the project\'s hours', async () => {
  const { logic } = await headless(doc());
  const [a, b, c] = logic.addLog('A send the sheet\nA fix the lamp\nA call Sam 1h tomorrow 14:30');
  const t = logic.fileLog(a.id, { project: 'work', ...logic.fileDraft(a) });
  assert.deepEqual([t.title, t.project, logic.state.tasks[0].id], ['send the sheet', 'work', t.id]); // new tasks go on top
  assert.equal(start(logic, FRI, t.id), undefined);
  assert.equal(logic.logStanding(at(logic, 0)), 'filed');
  const u = logic.fileLog(b.id, { project: 'home', title: 'Fix the lamp', dur: 30, date: FRI });
  assert.equal(start(logic, FRI, u.id), 19 * 60); // Home's hours are evenings, not after the last item at 22:00
  assert.equal(logic.state.tasks.at(-1).id, u.id); // Home adds at the bottom
  assert.deepEqual(logic.fileDraft(c), { id: c.id, title: 'call Sam', dur: 60, date: SAT, time: 870 });
  const v = logic.fileLog(c.id, { project: 'work', ...logic.fileDraft(c) });
  assert.equal(start(logic, SAT, v.id), 870);
});

test('a project with no hours that day still gets the first gap, not the end of the day', async () => {
  const { logic } = await headless(doc());
  const [a] = logic.addLog('A look at it');
  const t = logic.fileLog(a.id, { project: 'home', title: 'Look', dur: 30, date: SAT }); // evenings are weekdays only
  assert.equal(start(logic, SAT, t.id), 540);
});

test('filing into a new project, and a note that becomes the project, each one undo step', async () => {
  const { logic } = await headless(doc());
  const [q, i] = logic.addLog('Q @Dana who owns the key?\nI: one intake form');
  const d = logic.fileDraft(q); assert.deepEqual([d.title, d.dur], ['Ask Dana: who owns the key?', 15]);
  const t = logic.fileLog(q.id, { newProject: 'Access', ...d });
  assert.equal(logic.state.projects.find(p => p.id === t.project).name, 'Access');
  assert.equal(logic.logMarks()[t.id].code, 'Q');
  assert.equal(logic.fileLog(i.id, { newProject: 'One intake form', asProj: true }), null);
  assert.equal(logic.state.projects.length, 4); assert.equal(logic.logStanding(at(logic)), 'filed');
  logic.history(-1); logic.history(-1);
  assert.equal(logic.state.projects.length, 2); assert.equal(logic.state.tasks.length, 2); assert.equal(logic.logStanding(at(logic, 0)), 'open');
});

test('ticking works from either side; a question asks for its answer once', async () => {
  const { logic } = await headless(doc());
  const [q, a] = logic.addLog('Q who owns the key?\nA quick thing');
  const t = logic.fileLog(q.id, { project: 'work', ...logic.fileDraft(q), date: FRI });
  logic.toggleDone(logic.dayList(FRI).find(x => x.task === t.id).id, FRI);
  assert.deepEqual(logic.state.answer, { id: q.id, text: '' });
  assert.equal(logic.logStanding(at(logic, 0)), 'done');
  logic.setState({ answer: null }); logic.setAnswer(q.id, ' The platform team '); assert.equal(at(logic, 0).answer, 'The platform team');
  logic.toggleLog(q.id); assert.equal(logic.state.tasks.find(x => x.id === t.id).done, false);
  logic.toggleLog(q.id); assert.equal(logic.state.answer, null); // answered already
  logic.toggleLog(a.id); assert.deepEqual([at(logic).done, at(logic).doneAt], [true, FRI]); // never filed
  const [p] = logic.addLog('Q another?'); logic.setAnswer(p.id, 'Yes'); assert.equal(logic.logStanding(at(logic)), 'done'); assert.equal(logic.state.answer, null);
});

test('deleting a filed task or project puts the note back to file; clearing a finished one keeps it done', async () => {
  const { logic } = await headless(doc());
  const [a, b, c] = logic.addLog('A one\nA two\nI: three');
  const ta = logic.fileLog(a.id, { project: 'work', title: 'one' }), tb = logic.fileLog(b.id, { project: 'work', title: 'two' });
  logic.fileLog(c.id, { newProject: 'Three', asProj: true });
  logic.deleteTask(ta.id); assert.equal(logic.logStanding(at(logic, 0)), 'open');
  logic.toggleTask(tb.id); logic.commit(logic.purge([tb.id])); assert.equal(logic.logStanding(at(logic, 1)), 'done');
  logic.commit({ projects: logic.state.projects.filter(p => p.name !== 'Three') }); assert.equal(logic.logStanding(at(logic, 2)), 'note');
});

test('own codes: added once, usable at once', async () => {
  const { logic } = await headless(doc());
  assert.equal(logic.addCode('m', 'Morgan', true), true);
  for (const bad of [['m', 'Again'], ['A', 'Mine'], ['', 'None'], ['x', ' ']]) assert.equal(logic.addCode(...bad, true), false);
  const [m] = logic.addLog('M budget moved'); assert.deepEqual([m.code, logic.logStanding(m)], ['M', 'open']);
});

test('the screen: filters, the count to file, and finished ones folded away', async () => {
  const { logic } = await headless(doc());
  logic.addLog('A one\nA two\nQ @Dana three?\nnote'); logic.toggleLog(logic.state.log[0].id);
  logic.setState({ view: 'log', phone: true });
  const v = () => logic.renderVals(), texts = () => v().logDays.flatMap(g => g.rows.map(r => r.text)), press = l => v().logChips.find(c => c.label.startsWith(l)).go();
  assert.equal(v().logTabLabel, 'Log · 2'); assert.equal(texts().length, 4);
  press('To file'); assert.deepEqual(texts(), ['two', 'three?']);
  press('Actions'); assert.deepEqual(texts(), ['two']); assert.equal(v().logDoneLabel, 'Show 1 finished'); v().toggleLogDone(); assert.deepEqual(texts(), ['one', 'two']);
  press('Questions'); assert.deepEqual(v().whoChips.map(c => c.label), ['Anyone', 'Dana · 1']);
  logic.setState({ day: MON }); assert.deepEqual(texts(), []); // another day shows that day
  logic.setState({ logQ: 'dana' }); assert.deepEqual(texts(), ['three?']);
});

test('the log shows on one side at a time: in the projects list\'s place, or in the timeline\'s', async () => {
  const { logic } = await headless(doc());
  logic.setState({ phone: false, wide: true });
  const look = () => { const v = logic.renderVals(); return [v.logLeft, v.projDisplay, v.logRight, v.dayDisplay]; };
  assert.deepEqual(look(), [false, 'flex', false, 'block']);
  logic.renderVals().logToLeft(); assert.deepEqual(look(), [true, 'none', false, 'block']);
  logic.renderVals().logToRight(); assert.deepEqual(look(), [false, 'flex', true, 'none']);
  logic.renderVals().logToLeft(); assert.deepEqual(look(), [true, 'none', false, 'block']);
  logic.renderVals().viewProj(); assert.deepEqual(look(), [false, 'flex', false, 'block']);
  logic.setView('week'); logic.openLogbook(); logic.openLogbook('left'); assert.equal(logic.state.view, 'week'); // moving it left brings back the view it covered
  logic.setView('day'); logic.setState({ phone: true }); assert.equal(logic.logSide, null); // a phone has no left side
  logic.openLogbook(); assert.equal(logic.logSide, 'right');
});

test('next to the timeline: a filter survives changing day, a past day shows its own log, a coming day keeps today\'s', async () => {
  const { logic } = await headless(doc());
  const THU = '2026-12-10', v = () => logic.renderVals(), texts = () => v().logDays.flatMap(g => g.rows.map(r => r.text));
  logic.commit({ log: [{ id: 'old', day: THU, min: 600, code: '', text: 'yesterday' }] }); logic.addLog('A one\nnote');
  logic.setState({ phone: false, wide: true, panel: 'log' });
  assert.equal(v().logChips[0].label, 'Today'); assert.deepEqual(texts(), ['one', 'note']);
  logic.setState({ day: MON }); assert.deepEqual(texts(), ['one', 'note']);
  v().setLogDraft({ target: { value: 'planned ahead' } }); v().sendLog();
  assert.equal(logic.state.day, MON); assert.deepEqual(texts(), ['one', 'note', 'planned ahead']); // the timeline stays where it was
  logic.setState({ day: THU }); assert.deepEqual(texts(), ['yesterday']);
  v().logChips.find(c => c.label.startsWith('To file')).go(); logic.setState({ day: MON }); assert.deepEqual(texts(), ['one']);
});

test('an entry dropped on a project is filed at that place; on the timeline it asks for the project', async () => {
  const { logic } = await headless(doc());
  logic.setState({ phone: false, wide: true, view: 'log' });
  const inWork = () => logic.state.tasks.filter(t => t.project === 'work').map(t => t.title), drop = (id, where) => logic.dropEntry({ entry: id, fresh: true, newId: 'n1', orig: logic.dayList(FRI), ...where });
  const [a, q, c, d] = logic.addLog('A above\nQ @Dana below?\nA call Sam tomorrow 14:30\nA later');
  drop(a.id, { xproj: 'work', xBefore: 'spec' }); drop(q.id, { xproj: 'work', xBefore: null });
  assert.deepEqual(inWork(), ['above', 'Write spec', 'Ask Dana: below?']);
  assert.equal(logic.logStanding(at(logic, 1)), 'filed');
  drop(c.id, { xproj: 'work', xBefore: null }); // a day and time in the note's words still count
  const call = logic.state.tasks.find(t => t.title === 'call Sam'); assert.equal(dayplan.layout(logic.dayList(SAT))[logic.dayList(SAT).findIndex(i => i.task === call.id)], 870);
  drop(d.id, { overDay: MON }); assert.equal(logic.state.logFile.date, MON); assert.equal(logic.logStanding(at(logic)), 'open'); // nothing filed until a project is picked
  logic.setState({ logFile: null }); drop(d.id, {}); assert.equal(logic.state.logFile, null); // dropped nowhere
});

test('moving a filed entry\'s task to another project moves the entry along', async () => {
  const { logic } = await headless(doc());
  const [a] = logic.addLog('A one'); const t = logic.fileLog(a.id, { project: 'work', title: 'one' });
  logic.setState({ drag: { id: t.id, xproj: 'home', xBefore: 'kids' } }); logic.moveToProject(logic.state.drag);
  assert.equal(at(logic).project, 'home'); assert.deepEqual(logic.state.tasks.filter(x => x.project === 'home').map(x => x.title), ['one', 'Kids to bed']);
});

test('the left panel folds away in any view, and comes back as what was picked on the bar', async () => {
  const { logic } = await headless(doc());
  logic.setState({ phone: false, wide: true });
  const v = () => logic.renderVals();
  for (const view of ['day', 'week', 'wweek', 'span', 'log']) {
    logic.setView(view); logic.setPanel('projects'); logic.foldPanel(true);
    assert.deepEqual([v().panelFolded, v().panelDisplay, v().showHandle], [true, 'none', false], view);
    v().viewProj(); assert.deepEqual([v().panelFolded, v().panelDisplay, v().showHandle, v().projDisplay], [false, 'flex', true, 'flex'], view);
  }
  logic.setView('week'); logic.openLogbook('left'); logic.foldPanel(true); assert.equal(logic.logSide, null);
  v().logToLeft(); assert.equal(logic.logSide, 'left'); assert.equal(logic.state.view, 'week');
  logic.foldPanel(true); logic.openLogbook(); assert.deepEqual([logic.logSide, v().panelFolded], ['right', true]); // the log with the whole width
  logic.setState({ phone: true }); assert.notEqual(v().panelDisplay, 'none'); // a phone's projects sheet is not affected
  logic.setState({ phone: false, wide: false }); assert.equal(v().panelDisplay, 'flex'); // stacked layout: nothing to gain
});

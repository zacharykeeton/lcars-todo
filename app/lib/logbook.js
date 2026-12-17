// The captain's log: running notes, each with an optional code. Pure functions.
//
// An entry is { id, day, min, code, text, pre?, who?, answer?, done?, doneAt?, task?, project?, asProj? }:
//   day, min   when it was written (local date, minutes since midnight)
//   code       'A', 'Q', 'I', 'D', one of the person's own codes, or '' for a plain reference note
//   pre        what was cut off the front to get the code ("A "), so that "A good meeting" can be put back together
//   who        a question's "ask whom"; answer is what they said
//   task       the task it was filed as; asProj: it became project `project` itself
// Whether a filed entry is done is read from its task or project, never stored twice. done/doneAt on the entry are
// for entries ticked without being filed, and for ones whose finished task has since been deleted.

// todo: something to do (it is ticked, and waits under "To file"). The rest are notes. rule: drawn as a line across the
// log with its text in the middle, to set off a meeting; it is never filed.
export const BUILTIN = [
  { code: 'A', name: 'Action', plural: 'Actions', todo: true, color: '#FF9900' },
  { code: 'Q', name: 'Question', plural: 'Questions', todo: true, color: '#99CCFF' },
  { code: 'I', name: 'Idea', plural: 'Ideas', todo: false, color: '#FFCC99' },
  { code: 'D', name: 'Divider', plural: 'Dividers', todo: false, rule: true, color: '#CC99CC' },
];
export const NOTE = { code: '', name: 'Note', plural: 'Notes', todo: false, color: '#9999CC' };
const OWN = ['#FF9966', '#CC6666', '#CC99CC'];
// Built-in codes plus the person's own (saved as [{ code, name, todo }]).
export const codeList = own => [...BUILTIN, ...(own ?? []).map((c, i) => ({ ...c, plural: c.name, color: OWN[i % OWN.length] }))];
export const codeOf = (code, own) => codeList(own).find(c => c.code === code) ?? (code ? { ...NOTE, code, name: code, plural: code } : NOTE);

// "A call Sam" => { code: 'A', text: 'call Sam', pre: 'A ' }. Upper or lower case; "A:", "A." and "A -" work too, and so
// do the words ("Action call Sam", as dictation writes it). "I" needs punctuation, because "I think ..." is a sentence.
export function parseLog(raw, own) {
  const s = raw.trim().replace(/^[-*•]\s+/, '');
  for (const c of codeList(own)) {
    const bare = c.code === 'I' ? '' : '|\\s+', L = c.code.replace(/[^\w]/g, '\\$&');
    let m = s.match(new RegExp(`^${L}(?:\\s*[:,)]\\s*|\\.\\s+|\\s+[-–—]\\s*${bare})(?=\\S)`, 'i')); // "A. x" but not "A.M. x"
    if (!m) {
      const name = c.name.replace(/[^\w ]/g, '\\$&'), word = BUILTIN.some(b => b.code === c.code);
      // A bare word only counts for the built-in ones, and not where the sentence is plainly about the word itself.
      m = s.match(new RegExp(`^${name}(?:\\s*[:,]\\s*|\\.\\s+|\\s+[-–—]\\s*${word ? '|\\s+(?!(?:is|was|are|were|items?|of|from|about|on|that|for)\\b)' : ''})(?=\\S)`, 'i'));
    }
    if (m) return { code: c.code, text: s.slice(m[0].length), pre: m[0] };
  }
  return { code: '', text: s, pre: '' };
}
// "@Dana who owns the key?" => who: 'Dana'. Only questions carry a name.
export function parseWho(text) {
  const m = text.match(/(^|\s)@([\p{L}][\p{L}\p{N}'_-]*)[:,]?(?=\s|$)/u);
  if (!m) return { text, who: '' };
  const rest = (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  return rest ? { text: rest, who: m[2].replace(/_/g, ' ') } : { text, who: '' };
}
// What was typed or pasted, as entry fields: one entry per line that holds anything.
export function parseLines(raw, own) {
  return (raw ?? '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const e = parseLog(l, own);
    if (e.code !== 'Q') return e;
    const w = parseWho(e.text);
    return w.who ? { ...e, text: w.text, who: w.who } : e;
  });
}
// Changing an entry's code. Back to a plain note, the cut-off "A " returns to the front of the text.
export function recode(e, code) {
  if (code === e.code) return e;
  if (code) return { ...e, code };
  const { pre, ...rest } = e;
  return { ...rest, code: '', text: (pre ?? '') + e.text };
}

export const inOrder = log => log.map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.min - b.min || i - j)).map(([e]) => e);

// Where an entry stands, given the tasks and projects: 'note', 'open' (to do, not filed), 'filed' or 'done'.
export function standing(e, { tasks, projects, own }) {
  const t = e.task && tasks.find(x => x.id === e.task);
  if (t) return t.done ? 'done' : 'filed';
  if (e.asProj) { const p = projects.find(x => x.id === e.project); if (p) return p.done ? 'done' : 'filed'; }
  if (e.done) return 'done';
  return codeOf(e.code, own).todo ? 'open' : 'note';
}

// Tasks or projects changed: entries whose task is gone let go of it. A finished task that was cleared away leaves the
// entry done; an unfinished one puts it back among the entries to file. Returns the same array when nothing changed.
export function relink(log, before, after) {
  const tNow = new Map(after.tasks.map(t => [t.id, t])), pNow = new Set(after.projects.map(p => p.id));
  let changed = false;
  const out = log.map(e => {
    if (e.task && !tNow.has(e.task)) {
      changed = true;
      const was = before.tasks.find(t => t.id === e.task), { task, ...rest } = e;
      if (was?.done) return { ...rest, done: true, doneAt: was.doneAt ?? null };
      const { project, ...bare } = rest;
      return bare;
    }
    if (e.task && tNow.get(e.task).project !== e.project) { changed = true; return { ...e, project: tNow.get(e.task).project }; }
    if (e.asProj && !pNow.has(e.project)) {
      changed = true;
      const was = before.projects.find(p => p.id === e.project), { asProj, project, ...rest } = e;
      return was?.done ? { ...rest, done: true } : rest;
    }
    return e;
  });
  return changed ? out : log;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = log => new Map((log ?? []).map(e => [e.id, e]));
// What this device did to the log since the copy it last agreed on with the server.
export function logDiff(base, mine) {
  if (base === mine) return null;
  const b = byId(base), m = byId(mine);
  const put = (mine ?? []).filter(e => !b.has(e.id) || !same(b.get(e.id), e)), gone = [...b.keys()].filter(id => !m.has(id));
  return put.length || gone.length ? { put, gone } : null;
}
// The same changes made to another copy. Unlike the day lists, entries are independent of each other, so two devices'
// entries can always be combined; only an entry changed on both is settled, in favour of `diff`.
export function applyDiff(log, diff) {
  if (!diff) return log ?? [];
  const put = byId(diff.put), gone = new Set(diff.gone), out = (log ?? []).filter(e => !gone.has(e.id)).map(e => { const p = put.get(e.id); put.delete(e.id); return p ?? e; });
  return inOrder([...out, ...put.values()]);
}

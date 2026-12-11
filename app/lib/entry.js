// Reading typed task lines: "Call Sam 1h tomorrow 14:30". Pure functions.
import * as cal from './dates.js';

export function parseEntry(s) {
  s = s.trim(); let dur = 30, m;
  if ((m = s.match(/\s+(\d+(?:\.\d+)?)\s*h(?:\s*(\d+)\s*m?)?$/i))) { dur = Math.round(parseFloat(m[1]) * 60 + (+m[2] || 0)); s = s.slice(0, m.index); }
  else if ((m = s.match(/\s+(\d+)\s*m(?:in)?$/i))) { dur = +m[1]; s = s.slice(0, m.index); }
  return { title: s.trim() || 'Untitled', dur: Math.max(5, dur) };
}
export function importSpec(name) {
  return [
    `Format a task list for import into my planner${name ? ` (project: ${name})` : ''}. Output plain text only: one task per line, no bullets, numbering, headings, blank lines or commentary.`,
    '',
    'Each line: <task title> [duration] [date] [time] [| notes]',
    'The optional tokens go at the END of the line, separated by spaces, in any order.',
    '',
    'Duration (default 30m if omitted): 15m, 45m, 1h, 1.5h, 1h 30m',
    'Date: today, tomorrow, a weekday (Mon, Tuesday, Fri — means the next one, including today), 12 Oct, Oct 12, 12/10 (day/month), or 2026-10-12',
    'Time: 24-hour 14:30 or 9:05, or 12-hour 2pm / 9:15am',
    '',
    'Notes (optional): after the scheduling tokens, add " | " then details for the task — context, steps, links. Keep notes on the same line; write \\n for a line break inside notes. For longer notes you may instead put each note line on its own line directly below the task, indented with two spaces.',
    'Scheduling rules: no date and no time = unscheduled backlog task. Date only = placed after the other tasks that day. Time only = today at that time.',
    'Keep titles short and do not end a title with a word or number that could be read as a date, time or duration.',
    '',
    'Examples:',
    'Draft intro 45m',
    'Call Sam 1h tomorrow 14:30',
    'Review notes Fri | Check the Q3 numbers against the forecast',
    'Stand-up 15m 9am',
    'Book venue 20m 12 Oct',
  ].join('\n');
}
export function parseSched(s) {
  const T = cal.todayIso(), pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], WDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const ymd = (mo, d, y) => { const now = cal.parse(T); let dt = new Date(y ?? now.getFullYear(), mo, d); if (y == null && iso(dt) < T) dt = new Date(now.getFullYear() + 1, mo, d); return iso(dt); };
  let date = null, time = null, dur = null, m, hit = true;
  s = ' ' + s.trim();
  while (hit) {
    hit = false;
    const take = (re, fn) => { if (hit || !(m = s.match(re))) return; const v = fn(m); if (v == null) return; s = s.slice(0, m.index); hit = true; return v; };
    if (time == null) time = take(/\s+@?(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i, m => { let H = +m[1] % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0); return +m[2] > 59 || +m[1] > 12 ? null : H * 60 + (+m[2] || 0); })
      ?? take(/\s+@?([01]?\d|2[0-3]):([0-5]\d)$/, m => +m[1] * 60 + +m[2])
      ?? take(/\s+@([01]?\d|2[0-3])$/, m => +m[1] * 60) ?? null;
    if (date == null) date = take(/\s+(today|tod)$/i, () => T)
      ?? take(/\s+(tomorrow|tmrw)$/i, () => cal.shift(T, 1))
      ?? take(/\s+(\d{4})-(\d{2})-(\d{2})$/, m => `${m[1]}-${m[2]}-${m[3]}`)
      ?? take(/\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/, m => +m[2] < 1 || +m[2] > 12 ? null : ymd(+m[2] - 1, +m[1], m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null))
      ?? take(/\s+(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?$/i, m => { const k = MO.indexOf(m[2].slice(0, 3).toLowerCase()); return k < 0 ? null : ymd(k, +m[1]); })
      ?? take(/\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?$/i, m => { const k = MO.indexOf(m[1].slice(0, 3).toLowerCase()); return k < 0 ? null : ymd(k, +m[2]); })
      ?? take(/\s+(?:next\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\.?$/i, m => { const k = WDS.indexOf(m[1].slice(0, 3).toLowerCase()), n = (k - cal.parse(T).getDay() + 7) % 7; return cal.shift(T, n); }) ?? null;
    if (dur == null) dur = take(/\s+(\d+(?:\.\d+)?\s*h(?:\s*\d+\s*m?)?|\d+\s*m(?:in)?)$/i, m => m[1]) ?? null;
  }
  const { title, dur: d } = parseEntry(s + (dur ? ' ' + dur : ''));
  return { title, dur: d, date, time };
}

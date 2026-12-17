// Reads the Outlook calendar on this PC. Read only: nothing in Outlook is created, changed or answered.
// It drives classic Outlook's COM object through Windows PowerShell, which works with the new Outlook in daily use:
// classic shares the mailbox. Classic is then usually closed, so the script starts it unseen on an hours-old cache;
// it starts every sync group and waits before it reads. A read takes about 5 s, plus 30 s when started cold.
// The message text of a meeting is never read. The script is fixed text; its only inputs are two dates.
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

const SCRIPT = `param([string]$From, [string]$To, [string]$Out)
$ErrorActionPreference = 'Stop'
function Put($o) { [IO.File]::WriteAllText($Out, ($o | ConvertTo-Json -Depth 5 -Compress), (New-Object Text.UTF8Encoding $false)) }
$wasRunning = [bool](Get-Process OUTLOOK -ErrorAction SilentlyContinue)
$ol = $null; $why = ''
for ($i = 0; $i -lt 10 -and -not $ol; $i++) { try { $ol = New-Object -ComObject Outlook.Application } catch { $why = $_.Exception.Message; Start-Sleep -Seconds 2 } }
if (-not $ol) { Put @{ ok = $false; message = 'Classic Outlook did not answer: ' + $why }; exit 0 }
try {
  $ns = $ol.Session
  $me = ''; try { $me = [string]$ns.CurrentUser.Name } catch { }
  function SyncAll { try { $so = $ns.SyncObjects; for ($k = 1; $k -le $so.Count; $k++) { $so.Item($k).Start() } } catch { } }
  SyncAll
  if ($wasRunning) { Start-Sleep -Seconds 4 } else { Start-Sleep -Seconds 12; SyncAll; Start-Sleep -Seconds 13 }
  $items = $ns.GetDefaultFolder(9).Items
  $items.Sort('[Start]'); $items.IncludeRecurrences = $true
  $a = [datetime]::ParseExact($From, 'yyyy-MM-dd', $null); $b = [datetime]::ParseExact($To, 'yyyy-MM-dd', $null).AddDays(1)
  $list = @()
  foreach ($e in $items.Restrict("[Start] < '" + $b.ToString('g') + "' AND [End] > '" + $a.ToString('g') + "'")) {
    if ($list.Count -ge 1500) { break }
    $n = 0; $who = @(); try { $n = $e.Recipients.Count; if ($n -le 8) { foreach ($r in $e.Recipients) { $who += [string]$r.Name } } } catch { }
    $list += @{ id = [string]$e.GlobalAppointmentID; title = [string]$e.Subject; start = $e.Start.ToString('yyyy-MM-ddTHH:mm'); end = $e.End.ToString('yyyy-MM-ddTHH:mm'); allDay = [bool]$e.AllDayEvent; busy = [int]$e.BusyStatus; status = [int]$e.MeetingStatus; recurring = [bool]$e.IsRecurring; organizer = [string]$e.Organizer; people = $n; who = $who; place = [string]$e.Location }
  }
  Put @{ ok = $true; me = $me; items = $list }
} catch { Put @{ ok = $false; message = $_.Exception.Message } }
`;

// What the app keeps of an appointment. A series keeps one id through moves and cancellations, so an occurrence is
// the series plus its day.
const BUSY = ['free', 'tentative', 'busy', 'away', 'free']; // Outlook's 4 is "working elsewhere", which blocks nothing
export function toEvents(items, me = '') {
  const mins = t => +t.slice(11, 13) * 60 + +t.slice(14, 16);
  return items.map(x => {
    const sid = createHash('sha1').update(x.id || x.title + x.organizer).digest('hex').slice(0, 12), day = x.start.slice(0, 10), start = mins(x.start);
    const end = x.end.slice(0, 10) > day ? 1440 : mins(x.end), who = (x.who == null ? [] : [].concat(x.who)).filter(n => n && n !== me);
    const e = { id: x.recurring ? `${sid}@${day}` : sid, day, start, dur: Math.max(5, end - start), title: x.title, busy: BUSY[x.busy] ?? 'busy', alone: !x.people };
    if (x.recurring) e.series = sid;
    if (x.status === 5 || x.status === 7 || /^\s*cancell?ed:/i.test(x.title)) e.canceled = true;
    if (x.allDay) e.until = x.end.slice(0, 10); // the first day after it
    if (who.length) e.who = who;
    if (x.place) e.place = x.place;
    return e;
  });
}
// A new read laid over the saved one: days before the window keep what was last known about them, for a year.
export function merge(old, fresh, from, to, at) {
  const year = new Date(from + 'T12:00'); year.setFullYear(year.getFullYear() - 1);
  const past = (old?.events ?? []).filter(e => e.day < from && (e.until ?? e.day) <= from && e.day >= year.toLocaleDateString('en-CA'));
  return { at, from: old?.from && old.from < from ? old.from : from, to, me: fresh.me, events: [...past, ...fresh.events] };
}

// An Outlook that is still starting turns calls away (RPC_E_CALL_REJECTED, RPC_E_SERVERCALL_RETRYLATER): ask again.
export async function readCalendar(from, to, { read = readOnce, wait = 10000, tries = 3 } = {}) {
  for (let n = 1; ; n++) {
    try { return await read(from, to); } catch (e) { if (n >= tries || !/0x80010001|0x8001010A/i.test(e.message)) throw e; }
    await new Promise(r => setTimeout(r, wait));
  }
}
async function readOnce(from, to) {
  if (process.platform !== 'win32') throw new Error('Reading Outlook needs Windows with classic Outlook installed');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lcars-calendar-'));
  try {
    const script = path.join(dir, 'run.ps1'), out = path.join(dir, 'answer.json');
    await fs.writeFile(script, '\ufeff' + SCRIPT, 'utf8');
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const trouble = await new Promise(done => {
      const child = spawn(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, '-From', from, '-To', to, '-Out', out], { windowsHide: true });
      let err = ''; const t = setTimeout(() => { err += 'timed out after 2 minutes'; child.kill(); }, 120000);
      child.stderr.on('data', c => (err += c)); child.on('error', e => { clearTimeout(t); done(String(e.message)); }); child.on('close', () => { clearTimeout(t); done(err); });
    });
    let a = null; try { a = JSON.parse((await fs.readFile(out, 'utf8')).replace(/^\ufeff/, '')); } catch (e) {}
    if (!a?.ok) throw new Error((a?.message || trouble || 'Outlook gave no answer').trim().slice(0, 300));
    // ConvertTo-Json writes a one-item list as the item itself, and an empty one as null.
    return { me: a.me ?? '', events: toEvents(a.items == null ? [] : [].concat(a.items), a.me) };
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

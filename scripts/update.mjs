// Reads the public Acuity booking page and writes data/classes.json.
// It opens the page in a real browser and makes the same requests the page does.
// On GitHub it uses the Chrome that is already installed there.
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';

const OWNER = '0ee3a10c', BASE = process.env.ACUITY_BASE || 'https://app.acuityscheduling.com';
const OUT = process.env.OUT || new URL('../data/classes.json', import.meta.url);
const old = JSON.parse(await readFile(OUT, 'utf8').catch(() => '{"types":{},"events":[]}'));

const browser = await chromium.launch(process.env.CI ? { channel: 'chrome' } : {});
let raw;
try {
  const page = await browser.newPage({ timezoneId: 'Europe/London', locale: 'en-GB' });
  await page.goto(`${BASE}/schedule/${OWNER}/?template=class`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.BUSINESS?.appointmentTypes, null, { timeout: 30000 });
  raw = await page.evaluate(async owner => {
    const timezone = 'Europe/London', wait = ms => new Promise(r => setTimeout(r, ms));
    const json = async (url, body) => {
      const r = await fetch(url, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(`${r.status} from ${url.split('?')[0]}`);
      return r.json();
    };
    const all = Object.entries(window.BUSINESS.appointmentTypes).flatMap(([category, list]) => list.map(t => ({ ...t, category })));
    const types = all.filter(t => t.active && !t.private && (t.type === 'class' || t.type === 'series'));
    const feed = [], limit = 15;
    for (let offset = 0; offset < 1500; offset += limit) {
      const page = Object.values(await json('/api/scheduling/v1/availability/class', { owner, timezone, limit, offset, bookableAppointmentTypeIds: types.map(t => t.id), bookableCalendarIds: [...new Set(types.flatMap(t => t.calendarIDs))] })).flat();
      feed.push(...page);
      if (page.length < limit) break;
      await wait(400);
    }
    // The class feed gives only the first date of a course. This gives the rest.
    const sessions = {};
    for (const e of feed.filter(e => e.seriesClassCount > 1)) {
      const key = e.appointmentTypeId + '/' + e.calendarId;
      if (sessions[key]) continue;
      const q = new URLSearchParams({ owner, appointmentTypeId: e.appointmentTypeId, calendarId: e.calendarId, startDate: e.time.slice(0, 10), maxDays: 150, timezone });
      sessions[key] = Object.values(await json('/api/scheduling/v1/availability/times?' + q)).flat().map(s => s.time.slice(0, 16)).sort();
      await wait(400);
    }
    return { types: types.map(t => ({ id: t.id, name: t.name, category: t.category, minutes: t.duration, price: +t.price, description: t.description || '' })), feed, sessions };
  }, OWNER);
} finally { await browser.close(); }

const tidy = s => s.replace(/<[^>]+>/g, ' ').replace(/[\p{Extended_Pictographic}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
const short = s => { s = tidy(s); return s.length <= 220 ? s : s.slice(0, 220).replace(/\s+\S*$/, '') + '...'; };
const seen = new Set(), events = [];
for (const e of raw.feed) {
  const start = e.time.slice(0, 16), id = e.appointmentTypeId + start + e.calendarId;
  if (seen.has(id)) continue; seen.add(id);
  const ev = { type: e.appointmentTypeId, calendar: e.calendarId, start, spots: Math.max(0, e.slotsAvailable ?? 0) };
  if (e.seriesClassCount > 1) {
    ev.count = e.seriesClassCount;
    const all = raw.sessions[e.appointmentTypeId + '/' + e.calendarId] || [];
    const from = all.indexOf(start), run = from < 0 ? [] : all.slice(from, from + ev.count);
    const runs = raw.feed.filter(x => x.appointmentTypeId === e.appointmentTypeId && x.calendarId === e.calendarId).length;
    const before = old.events.find(o => o.type === ev.type && o.start === start)?.sessions;
    // Full courses hide their later dates, so keep the ones found earlier.
    if (run.length === ev.count && (runs === 1 || run.length * runs === all.length)) ev.sessions = run;
    else if (before) ev.sessions = before;
  }
  events.push(ev);
}
events.sort((a, b) => a.start.localeCompare(b.start) || a.type - b.type);
if (!events.length) throw new Error('No classes found, so the saved data was left alone. Acuity may have changed its page.');

const used = new Set(events.map(e => e.type));
const types = Object.fromEntries(raw.types.filter(t => used.has(t.id)).map(({ id, ...t }) => [id, { ...t, name: tidy(t.name), description: short(t.description) }]));
const rows = o => Object.entries(o).map(([k, v]) => `    "${k}": ${JSON.stringify(v)}`).join(',\n');
await writeFile(OUT, `{\n  "checked": "${new Date().toISOString().slice(0, 19)}Z",\n  "types": {\n${rows(types)}\n  },\n  "events": [\n${events.map(e => '    ' + JSON.stringify(e)).join(',\n')}\n  ]\n}\n`);
console.log(`Saved ${events.length} classes of ${used.size} types.`);

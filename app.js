import { parse, run, iso, isEvening, isWeekend, TECH } from './search.js';
import { load } from './model.js';

const BOOK = 'https://maxspottery.as.me/schedule/0ee3a10c/appointment/';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const asDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmt = (s, o) => asDate(s).toLocaleDateString('en-GB', o);
const LONG = { weekday: 'long', day: 'numeric', month: 'long' }, SHORT = { day: 'numeric', month: 'short' };
const time = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + (m ? '.' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); };
const length = m => [m >= 60 ? Math.floor(m / 60) + (m < 120 ? ' hour' : ' hours') : '', m % 60 ? m % 60 + ' min' : ''].filter(Boolean).join(' ');
const CLASS = { 'Classes': 'cls', 'Taster Sessions': 'taste', 'Kids Club': 'kids', 'Paint-a-Pot': 'paint' };
const cls = e => CLASS[e.category] || 'taste';
const EXAMPLES = ['Date night in February', 'Beginners under £40', 'Something for a 5 year old', 'Learn the wheel at the weekend'];

// Each filter: options within one filter widen the results, separate filters narrow them.
const FILTERS = {
  who: { label: 'Who is it for?', opts: { adults: ['Adults', e => e.who === 'adults'], couples: ['Couples', e => e.who === 'couples'], kids: ['Children', e => e.who === 'kids'] } },
  level: { label: 'Experience', opts: { beginner: ['Never tried it', e => e.level !== 'experienced'], experienced: ['Done some before', e => e.level !== 'beginner'] } },
  tech: { label: 'What you’ll do', opts: Object.fromEntries(Object.entries(TECH).map(([k, v]) => [k, [v, e => e.tech.includes(k)]])) },
  when: { label: 'When', opts: { day: ['Weekday daytime', e => !isWeekend(e) && !isEvening(e)], eve: ['Weekday evening', e => !isWeekend(e) && isEvening(e)], wkd: ['Weekend', isWeekend] } },
  format: { label: 'How long', opts: { one: ['One-off session', e => e.count === 1], course: ['Course over several weeks', e => e.count > 1] } },
  extra: { label: 'Also', opts: { spaces: ['Has spaces', e => e.spots > 0], byob: ['Bring your own drinks', e => e.extra === 'byob'], homeed: ['Home education', e => e.extra === 'homeed'] }, all: true },
};
const state = { q: '', off: [], f: {}, age: '', price: '', month: 0, day: '' };
let events = [], months = [];

function filterRules() {
  const r = [];
  for (const [k, f] of Object.entries(FILTERS)) {
    const on = state.f[k] || []; if (!on.length) continue;
    const clear = v => () => { state.f[k] = v ? on.filter(x => x !== v) : []; };
    if (f.all) on.forEach(v => r.push({ label: f.opts[v][0], test: f.opts[v][1], clear: clear(v) }));
    else r.push({ label: on.map(v => f.opts[v][0]).join(' or '), test: e => on.some(v => f.opts[v][1](e)), clear: clear() });
  }
  if (state.age) r.push({ label: 'Age ' + state.age, test: e => e.ages && +state.age >= e.ages[0] && +state.age <= e.ages[1], clear: () => { state.age = ''; } });
  if (state.price) r.push({ label: '£' + state.price + ' or less', test: e => e.price <= +state.price, clear: () => { state.price = ''; } });
  return r;
}
function drawFilters() {
  const buttons = Object.entries(FILTERS).map(([k, f]) => `<fieldset><legend>${f.label}</legend><div class="opts">${Object.entries(f.opts).map(([v, [l]]) => `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="${(state.f[k] || []).includes(v)}">${l}</button>`).join('')}</div></fieldset>`);
  const ages = Array.from({ length: 15 }, (_, i) => i + 2);
  $('fields').innerHTML = buttons.join('') +
    `<div><label class="lab" for="age">Child's age</label><select id="age"><option value="">Any age</option>${ages.map(a => `<option ${state.age == a ? 'selected' : ''}>${a}</option>`).join('')}</select></div>` +
    `<div><label class="lab" for="price">Most you'd pay per booking</label><select id="price"><option value="">Any price</option>${[20, 35, 50, 100, 150, 200].map(p => `<option value="${p}" ${state.price == p ? 'selected' : ''}>£${p}</option>`).join('')}</select></div>`;
}

const spaces = e => e.spots ? e.spots + (e.who === 'couples' ? (e.spots === 1 ? ' couple’s space' : ' couples’ spaces') : e.spots === 1 ? ' space' : ' spaces') + ' left' : 'Full, waitlist only';
function calendarLink(e) {
  const [h, m] = e.time.split(':').map(Number), end = h * 60 + m + e.minutes, p = n => String(n).padStart(2, '0'), d = e.date.replace(/-/g, '');
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&ctz=Europe/London&text=' + encodeURIComponent(e.name) + `&dates=${d}T${p(h)}${p(m)}00/${d}T${p(Math.floor(end / 60))}${p(end % 60)}00`;
}
function card(e, on) {
  const nth = on ? e.sessions.findIndex(s => s.startsWith(on)) : 0, t = nth > 0 ? e.sessions[nth].slice(11, 16) : e.time;
  const len = e.count > 1 ? `${e.count} sessions` : length(e.minutes);
  return `<details class="ev"><summary><span class="t ${cls(e)}">${time(t)}</span><span class="n">${esc(e.name)}<small>£${e.price}${e.who === 'couples' ? ' for two' : ''}, ${len}${nth > 0 ? `. This is session ${nth + 1}, starts ${fmt(e.date, SHORT)}` : ''}</small><small class="${e.spots < 3 ? 'low' : ''}">${spaces(e)}</small></span></summary><div class="more">
<p>${esc(e.about)}</p>${e.count > 1 ? `<p>${length(e.minutes)} in total. ${e.sessions.length > 1 ? 'Sessions: ' + e.sessions.map(s => fmt(s.slice(0, 10), SHORT) + (s.slice(11, 16) !== e.time ? ' at ' + time(s.slice(11, 16)) : '')).join(', ') : 'Starts ' + fmt(e.date, SHORT)}.</p>` : ''}
<a class="book" href="${BOOK}${encodeURIComponent(e.type)}/calendar/${encodeURIComponent(e.calendar)}" target="_blank" rel="noopener">${e.spots ? 'Book this class' : 'Join the waitlist'}</a>${e.count > 1 ? '' : `<a class="gc" href="${calendarLink(e)}" target="_blank" rel="noopener">Add to Google Calendar</a>`}</div></details>`;
}

let rules = [];
function draw(jump) {
  const p = parse(state.q, events), typed = p.rules.map((r, i) => ({ r, i })).filter(x => !state.off.includes(x.i)).map(({ r, i }) => ({ label: r.label, test: r.test, clear: () => state.off.push(i) }));
  rules = [...typed, ...filterRules()];
  const { hits, dropped } = run(rules, events), searching = rules.length > 0;
  if (jump && hits.length) state.month = months.indexOf(hits[0].date.slice(0, 7));

  const n = filterRules().length;
  $('fcount').textContent = n ? `Filters (${n})` : 'Filters';
  $('examples').hidden = !!state.q;
  $('status').innerHTML = (searching ? rules.map((r, i) => `<button class="tag" data-r="${i}" aria-label="Remove ${esc(r.label)}">${esc(r.label)}</button>`).join('') + '<button id="reset">Clear all</button>' : '') +
    (dropped ? `<p>Nothing matches all of that. These are the closest, leaving out “${esc(dropped)}”.</p>` : '') +
    (p.ignored.length ? `<p>No class mentions ${p.ignored.map(w => '“' + esc(w) + '”').join(' or ')}, so that was skipped.</p>` : '');

  // calendar
  const ym = months[state.month], [y, m] = ym.split('-').map(Number), today = iso(new Date());
  $('mon').textContent = fmt(ym + '-01', { month: 'long', year: 'numeric' });
  $('prev').disabled = !state.month; $('next').disabled = state.month === months.length - 1;
  const by = {};
  for (const e of hits) e.sessions.forEach((s, i) => { if (s.startsWith(ym)) (by[s.slice(0, 10)] ||= []).push({ e, i, t: s.slice(11, 16) }); });
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<div class="dow">${d}</div>`).join('') + '<div class="pad"></div>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const s = ym + '-' + String(d).padStart(2, '0'), x = (by[s] || []).sort((a, b) => a.t.localeCompare(b.t));
    g += `<button class="day${s === state.day ? ' on' : ''}${s === today ? ' today' : ''}" data-d="${s}" ${x.length ? '' : 'disabled'} aria-label="${fmt(s, LONG)}, ${x.length} ${x.length === 1 ? 'session' : 'sessions'}"><b>${d}</b>${x.map(({ e, i, t }) => `<span class="chip ${cls(e)}${i ? ' later' : ''}">${time(t)} ${esc(e.name)}</span>`).join('')}</button>`;
  }
  $('grid').innerHTML = g + '<div class="pad"></div>'.repeat((7 - (lead + days) % 7) % 7);

  // list: one day, all matches for a search, or the month
  const show = state.day ? (by[state.day] || []).map(x => x.e) : searching ? hits : hits.filter(e => e.date.startsWith(ym));
  $('rh').textContent = state.day ? fmt(state.day, LONG) : searching ? `${show.length} ${show.length === 1 ? 'match' : 'matches'}` : `Starting in ${fmt(ym + '-01', { month: 'long' })}`;
  $('clearday').hidden = !state.day;
  let last = '';
  $('list').innerHTML = show.map(e => { const h = !state.day && e.date !== last ? `<h3 class="dt">${fmt(e.date, LONG)}</h3>` : ''; last = e.date; return h + card(e, state.day); }).join('') || `<p>${searching ? 'Nothing fits. Remove one of the tags above to see more.' : 'No new classes start this month.'}</p>`;
}
const change = () => { state.day = ''; drawFilters(); draw(true); };

function wire() {
  $('examples').innerHTML = EXAMPLES.map(x => `<button type="button">${x}</button>`).join('');
  const search = v => { state.q = v; state.off = []; change(); };
  let timer; $('q').oninput = e => { clearTimeout(timer); timer = setTimeout(() => search(e.target.value), 250); };
  $('search').onsubmit = e => { e.preventDefault(); clearTimeout(timer); search($('q').value); $('q').blur(); $('status').scrollIntoView({ block: 'start' }); };
  $('examples').onclick = e => { if (e.target.tagName === 'BUTTON') { $('q').value = e.target.textContent; search($('q').value); } };
  $('fields').onclick = e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    const { f, v } = b.dataset, on = state.f[f] || [];
    state.f[f] = on.includes(v) ? on.filter(x => x !== v) : [...on, v]; change();
    document.querySelector(`[data-f="${f}"][data-v="${v}"]`).focus();
  };
  $('fields').onchange = e => { const id = e.target.id; state[id] = e.target.value; change(); $(id).focus(); };
  $('status').onclick = e => {
    if (e.target.id === 'reset') { state.f = {}; state.age = state.price = ''; $('q').value = ''; search(''); }
    else if (e.target.dataset.r) { rules[e.target.dataset.r].clear(); change(); }
  };
  $('prev').onclick = () => { state.month--; state.day = ''; draw(); };
  $('next').onclick = () => { state.month++; state.day = ''; draw(); };
  $('clearday').onclick = () => { state.day = ''; draw(); };
  $('grid').onclick = e => {
    const b = e.target.closest('.day'); if (!b) return;
    state.day = state.day === b.dataset.d ? '' : b.dataset.d; draw();
    if (state.day) $('results').scrollIntoView({ block: innerWidth <= 940 ? 'start' : 'nearest' });
  };
}

async function start() {
  try {
    const get = async f => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw Error(r.status); return r.json(); };
    const [data, notes] = await Promise.all([get('data/classes.json'), get('data/notes.json')]);
    const today = iso(new Date()), checked = new Date(data.checked);
    events = load(data, notes).filter(e => e.date >= today);
    if (!events.length) throw Error('no upcoming classes');
    months = [...new Set(events.flatMap(e => e.sessions.map(s => s.slice(0, 7))))].filter(m => m >= today.slice(0, 7)).sort();
    $('asof').textContent = 'Last checked ' + checked.toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Europe/London' }) + '.';
    wire(); drawFilters(); draw();
    if (Date.now() - checked > 2 * 864e5) $('results').insertAdjacentHTML('afterbegin', `<p>These spaces were last checked on ${checked.toLocaleDateString('en-GB', LONG)}, so they may be out of date.</p>`);
  } catch (err) {
    console.error(err);
    $('list').innerHTML = '<p>The class list did not load. <a href="https://app.acuityscheduling.com/schedule/0ee3a10c/?template=class" target="_blank" rel="noopener">See classes on the booking page</a></p>';
  }
}
start();

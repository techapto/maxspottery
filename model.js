// Joins the scraped data with the hand-written notes, and guesses sensible
// tags for any new class that has no note yet.
import { words } from './search.js';

function guess(t) {
  const s = (t.name + ' ' + (t.description || '')).toLowerCase(), n = t.name.toLowerCase();
  const kids = t.category === 'Kids Club' || /\bkids?\b|children|little potters/.test(n);
  const ages = n.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/);
  const tech = [];
  if (/throwing|wheel/.test(s)) tech.push('wheel');
  if (/hand ?-?build|slab|coil|sculpt/.test(s)) tech.push('hand');
  if (/paint|glazing session|decorative/.test(n)) tech.push('glaze');
  return {
    about: t.description || '', who: kids ? 'kids' : /date night|couple/.test(n) ? 'couples' : 'adults',
    ages: kids ? (ages ? [+ages[1], +ages[2]] : [4, 16]) : undefined,
    level: /beginner plus/.test(n) ? 'experienced' : /beginner|no experience|no previous experience/.test(s) ? 'beginner' : 'any',
    tech, extra: /not a byob|non-alcoholic/.test(s) ? 'dry' : /byob/.test(s) ? 'byob' : /home ed/.test(s) ? 'homeed' : undefined,
  };
}

export function load(data, notes) {
  return data.events.filter(e => data.types[e.type]).map((e, id) => {
    const t = data.types[e.type], n = { ...guess(t), ...notes[e.type] };
    const [date, time] = e.start.split('T'), [y, m, d] = date.split('-').map(Number), [h, min] = time.split(':').map(Number);
    const sessions = e.sessions || [e.start];
    return { id, type: e.type, calendar: e.calendar, date, time, hour: h + min / 60, dow: new Date(y, m - 1, d).getDay(), spots: e.spots,
      sessions, count: e.count || sessions.length, name: t.name, category: t.category, minutes: t.minutes, price: t.price, ...n,
      text: words(t.name + ' ' + n.about) };
  }).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

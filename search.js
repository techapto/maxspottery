// Turns a plain sentence ("date night in February under £100") into tests that
// each class either passes or fails. No AI and no network: just rules.
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const DAYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const NUM = {one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
const STOP = new Set(`a an the and or of in on at to for from with without my me i im i'm we us our you your is are be can could would like want wants need looking look find show see any anything something some thing things that this it its do does did doing have has had go going get book booking what whats what's when where which who how there class classes session sessions pottery ceramics clay studio please make making made learn try trying give gift present good best nice fun total complete completely really very just about around near time times available availability not no than up out all am pm new next night day days week weeks month people person per free who's whos old year years olds friend friends mum dad mother father him her he she they them maybe also really thats that's suitable ideas idea activity activities event events work home take bring by if so but lesson lessons workshop workshops club clubs set`.split(/\s+/));
const SYN = {cup:'mug',cups:'mug',dinosaur:'tacosaurus',dinosaurs:'tacosaurus',taco:'tacosaurus',plate:'sushi',plates:'sushi',houseplant:'plant',houseplants:'plant',socialise:'social',singles:'mingle',single:'mingle',solo:'mingle',alone:'mingle',ornament:'sign',islamic:'ramadan'};

export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const cap = s => s[0].toUpperCase() + s.slice(1);
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const nice = s => { const [, m, d] = s.split('-').map(Number); return d + ' ' + cap(MONTHS[m - 1].slice(0, 3)); };
const clock = h => (Math.floor(h) % 12 || 12) + (h % 1 ? '.' + String(Math.round(h % 1 * 60)).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm');

export const isEvening = e => e.hour >= 17;
export const isWeekend = e => e.dow === 0 || e.dow === 6;
export const TECH = { wheel: 'Wheel throwing', hand: 'Handbuilding', glaze: 'Painting and glazing' };

const near = (a, b) => { // one typo apart
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
const stem = w => w.replace(/(?:ies)$/, 'y').replace(/([^s])s$/, '$1');

export function parse(query, events, now = new Date()) {
  let q = ' ' + query.toLowerCase().replace(/[’‘]/g, "'").replace(/[?!,;:()"]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ') + ' ';
  const rules = [], groups = {}, today = plus(now, 0);
  const add = (label, test) => rules.push({ label, test });
  // Several values of one kind ("Friday or Saturday") widen the search.
  const either = (kind, label, test) => {
    if (!groups[kind]) { groups[kind] = { label, tests: [test] }; const g = groups[kind]; rules.push({ get label() { return g.label; }, test: e => g.tests.some(t => t(e)) }); }
    else if (!groups[kind].label.split(' or ').includes(label)) { groups[kind].label += ' or ' + label; groups[kind].tests.push(test); }
  };
  const take = (re, fn) => { q = q.replace(re, (...m) => { const r = fn(...m); return r === false ? m[0] : ' '; }); };
  const NOT = "(?:\\b(not|no|without|except|don't want|but not)\\s+(?:a\\s+|on\\s+|any\\s+)?)?";
  const pick = (body, kind, label, test) => take(new RegExp(NOT + '\\b(?:' + body + ')\\b', 'g'), (m, neg) => { neg ? add('not ' + label.toLowerCase(), e => !test(e)) : either(kind, label, test); });
  const range = (label, a, b) => { const x = iso(a), y = iso(b); either('date', label, e => e.date >= x && e.date <= y); };
  const yearFor = (m, d) => { const y = now.getFullYear(); return new Date(y, m, d || 28) < today ? y + 1 : y; };

  // price
  take(/(?:under|below|less than|cheaper than|max(?:imum)?(?: of)?|up to|no more than|within)\s*£?\s*(\d+)(?!\s*(?:pm|am|people|year|yr|week|hour|of us))(?:\s*(?:pounds|quid))?/g, (m, n) => add('£' + n + ' or less', e => e.price <= +n));
  take(/(?:over|more than|above|at least)\s*£\s*(\d+)/g, (m, n) => add('over £' + n, e => e.price > +n));
  take(/£\s*(\d+)\s*(?:-|to)\s*£?\s*(\d+)/g, (m, a, b) => add(`£${a} to £${b}`, e => e.price >= +a && e.price <= +b));
  take(/£\s*(\d+)(?:\s*(?:or less|max|budget))?|\b(\d+)\s*(?:pounds|quid)/g, (m, a, b) => add('£' + (a || b) + ' or less', e => e.price <= +(a || b)));
  take(/\b(?:cheap|cheapest|budget|affordable|inexpensive)\b/g, () => either('cheap', '£35 or less', e => e.price <= 35));

  // children and ages
  const age = n => +n >= 18 ? either('who', 'Adults', e => e.who !== 'kids') : either('age', 'Age ' + n, e => e.ages && +n >= e.ages[0] && +n <= e.ages[1]);
  take(/\b(\d{1,2})(?:\s*(?:and|&|or)\s*(\d{1,2}))?\s*[- ]?(?:years?[- ]olds?|yrs?[- ]olds?|yo\b|y\/o)/g, (m, a, b) => { age(a); if (b) age(b); });
  take(/\b(?:ages?|aged)\s*(\d{1,2})(?:\s*(?:and|&|or)\s*(\d{1,2}))?/g, (m, a, b) => { age(a); if (b) age(b); });
  take(/\b(?:home[- ]?ed(?:ucated|ucation)?|home[- ]?school(?:ed|ing|er|ers)?)\b/g, () => either('homeed', 'Home education', e => e.extra === 'homeed'));
  take(/\btoddlers?\b/g, () => either('age', 'Toddlers', e => e.ages && e.ages[0] <= 3));
  take(/\bteen(?:s|ager|agers|age)?\b/g, () => either('age', 'Teens', e => e.ages && e.ages[1] >= 13));
  take(/\b(?:kids?|child(?:ren)?(?:'s)?|sons?|daughters?|family|families|grand(?:son|daughter|child|children|kids)|little ones?)\b/g, () => { if (!groups.age) either('who', 'Children', e => e.who === 'kids'); });
  take(/\b(?:adults?|grown[- ]?ups?)\b/g, () => either('who', 'Adults', e => e.who !== 'kids'));

  // dates
  take(/\bvalentine'?s?(?:\s+day)?\b/g, () => { const y = yearFor(1, 14); range('around Valentine’s', new Date(y, 1, 5), new Date(y, 1, 20)); either('who', 'Couples', e => e.who === 'couples'); });
  const mon = MONTHS.map(m => m + '|' + m.slice(0, 3)).join('|') + '|sept';
  const mi = s => MONTHS.findIndex(m => m.startsWith(s.slice(0, 3)));
  const oneDate = (d, m) => { const x = new Date(yearFor(m, +d), m, +d); range(nice(iso(x)), x, x); };
  take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${mon})\\b(?:\\s+20\\d\\d)?`, 'g'), (m, d, x) => oneDate(d, mi(x)));
  take(new RegExp(`\\b(${mon})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\d)`, 'g'), (m, x, d) => oneDate(d, mi(x)));
  take(/\b(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/g, (m, d, x) => +x < 1 || +x > 12 ? false : oneDate(d, +x - 1));
  take(new RegExp(`\\b(${mon})\\b(?:\\s+20\\d\\d)?`, 'g'), (m, x, at, all) => {
    if (x === 'may' && !/(?:in|for|during|early|late|mid|or|and|april)\s$/.test(all.slice(0, at)) && all.trim() !== 'may' && !/^may\s+20|^may\s*$/.test(all.slice(at))) return;
    const i = mi(x), y = yearFor(i); range(cap(MONTHS[i]), new Date(y, i, 1), new Date(y, i + 1, 0));
  });
  const sat = plus(today, today.getDay() === 0 ? -1 : 6 - today.getDay()), week = plus(today, 7 - ((today.getDay() + 6) % 7));
  take(/\bthis weekend\b/g, () => range('this weekend', sat, plus(sat, 1)));
  take(/\bnext weekend\b/g, () => range('next weekend', plus(sat, 7), plus(sat, 8)));
  take(/\bthis week\b/g, () => range('this week', today, plus(week, -1)));
  take(/\bnext week\b/g, () => range('next week', week, plus(week, 6)));
  take(/\bthis month\b/g, () => range('this month', today, new Date(now.getFullYear(), now.getMonth() + 1, 0)));
  take(/\bnext month\b/g, () => range('next month', new Date(now.getFullYear(), now.getMonth() + 1, 1), new Date(now.getFullYear(), now.getMonth() + 2, 0)));
  take(/\b(?:next|within|in the next|coming)\s+(\d+|two|three|four|five|six)\s+(week|month)s?\b/g, (m, n, u) => { n = NUM[n] || +n; range(`next ${n} ${u}s`, today, u === 'week' ? plus(today, 7 * n) : new Date(now.getFullYear(), now.getMonth() + n, now.getDate())); });
  take(/\b(?:today|tonight)\b/g, () => range('today', today, today));
  take(/\btomorrow\b/g, () => range('tomorrow', plus(today, 1), plus(today, 1)));

  // couples, before "night" is read as evening
  take(/\bdate[- ]nights?\b/g, () => either('who', 'Couples', e => e.who === 'couples'));
  take(/\b(?:for|on|a) (?:a )?(?:romantic )?date\b|\b(?:romantic|couples?|partner|boyfriend|girlfriend|husband|wife|fianc[eé]e?|anniversary)\b/g, () => either('who', 'Couples', e => e.who === 'couples'));

  // times and days
  const hour = (h, m, ap) => { h = +h + (m ? +m / 60 : 0); return ap === 'pm' && h < 12 ? h + 12 : !ap && h < 8 ? h + 12 : h; };
  take(/\bafter\s+(\d{1,2})(?:[.:](\d\d))?\s*(am|pm)?\b/g, (m, h, n, ap) => { const x = hour(h, n, ap); add('from ' + clock(x), e => e.hour >= x); });
  take(/\bbefore\s+(\d{1,2})(?:[.:](\d\d))?\s*(am|pm)?\b/g, (m, h, n, ap) => { const x = hour(h, n, ap); add('before ' + clock(x), e => e.hour < x); });
  pick('weekends?', 'dow', 'Weekend', isWeekend);
  pick('week ?days?|midweek', 'dow', 'Weekdays', e => !isWeekend(e));
  DAYS.forEach((d, i) => pick(`${d}s?|${d.slice(0, 3)}s?${i === 2 ? '|tues' : i === 4 ? '|thur|thurs' : ''}`, 'dow', cap(d), e => e.dow === i));
  pick('evenings?|nights?|after work', 'when', 'Evening', isEvening);
  pick('mornings?', 'when', 'Morning', e => e.hour < 12);
  pick('afternoons?', 'when', 'Afternoon', e => e.hour >= 12 && e.hour < 17);
  pick('day ?time|during the day', 'when', 'Daytime', e => !isEvening(e));

  // group size
  take(/\b(?:group|party) of (\d+|two|three|four|five|six|seven|eight|nine|ten)\b|\b(\d+|two|three|four|five|six|seven|eight|nine|ten) (?:people|of us|friends|adults|places|spaces|spots)\b/g, (m, a, b) => { const n = NUM[a || b] || +(a || b); add(n + ' spaces', e => (e.who === 'couples' ? e.spots * 2 : e.spots) >= n); });
  take(/\b(?:spaces?|spots?|places?|availability|available|not full)\b(?: left)?/g, () => either('spaces', 'Has spaces', e => e.spots > 0));

  // format
  take(/\b(\d+|two|three|four|five|six)[- ]weeks?\b(?: courses?)?/g, (m, n) => { n = NUM[n] || +n; either('format', n + '-session course', e => e.count === n); });
  take(/\b(?:one|1|full|whole)[- ]day\b(?: courses?)?/g, () => either('format', 'Full day', e => e.count === 1 && e.minutes >= 300));
  take(/\b(?:one[- ]offs?|tasters?|drop[- ]?ins?|just once|single sessions?)\b/g, m => either('format', 'One-off', e => e.count === 1));
  take(/\b(?:courses?|weekly|every week|regular)\b/g, () => { if (!groups.format) either('format', 'Course', e => e.count > 1); });

  // experience
  take(/\b(?:never (?:tried|done|made|thrown|used)|(?:total |complete |absolute )?beginners?(?! plus)|first[- ]tim(?:e|er|ers)|new to|novices?|no experience|newbies?|start(?:er|ing out))\b/g, () => either('level', 'Beginners', e => e.level !== 'experienced'));
  take(/\b(?:beginners? plus|experienced|improvers?|intermediates?|advanced|(?:some|have) experience|done (?:it |this |some |a course )?before)\b/g, () => either('level', 'Some experience', e => e.level !== 'beginner'));

  // technique
  pick('(?:potter\'?s )?wheels?|throw(?:ing|n)?|spinning', 'tech', TECH.wheel, e => e.tech.includes('wheel'));
  pick('hand[- ]?build(?:ing)?|slabs?|coil(?:ing)?|sculpt(?:ing|ure)?|pinch pots?', 'tech', TECH.hand, e => e.tech.includes('hand'));
  pick('paint(?:ing)?(?:[- ]a[- ]pot)?|glaz(?:e|es|ing)|decorat(?:e|ing|ive)|sgraffito', 'tech', TECH.glaze, e => e.tech.includes('glaze'));

  // drinks
  take(/\b(?:alcohol[- ]free|non[- ]alcoholic|no alcohol|without alcohol|no drinking|sober)\b/g, () => either('drink', 'No alcohol', e => e.extra !== 'byob'));
  take(/\b(?:byob|byo|bring (?:a|our|my|your) (?:own )?(?:bottle|drinks?|wine|booze)|wine|drinks|alcohol|booze|boozy)\b/g, () => either('drink', 'Bring your own drinks', e => e.extra === 'byob'));

  // whatever is left has to appear in the class name or description
  const vocab = new Set(events.flatMap(e => e.text.split(' ')));
  const ignored = [];
  for (const raw of new Set(q.trim().split(/[\s/-]+/))) {
    const w = raw.replace(/^'+|'+$|'s$/g, '');
    if (w.length < 3 || STOP.has(w) || STOP.has(raw) || /^\d+$/.test(w)) continue;
    let s = stem(SYN[w] || w);
    if (!vocab.has(s) && s.length > 4) s = [...vocab].find(v => v.length > 3 && near(v, s)) || s;
    if (vocab.has(s)) add('“' + s + '”', e => e.text.split(' ').includes(s)); else ignored.push(w);
  }
  return { rules, ignored };
}
export const words = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(stem).join(' ');

// Apply rules. If nothing fits, find the single rule whose removal helps most.
export function run(rules, events) {
  const hits = events.filter(e => rules.every(r => r.test(e)));
  if (hits.length || rules.length < 2) return { hits, dropped: null };
  let best = { hits: [], dropped: null };
  for (const r of rules) {
    const h = events.filter(e => rules.every(x => x === r || x.test(e)));
    if (h.length && (!best.hits.length || h.length < best.hits.length)) best = { hits: h, dropped: r.label };
  }
  return best;
}

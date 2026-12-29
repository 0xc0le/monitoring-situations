// Status rules for the Cuba card. These mirror head(), ban() and allNotices() in
// cuba-flight-tracker/public/app.js. If the rules change there, change them here too.
const TZ = 'America/New_York', H = 3600e3;
const time = (t, o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) => new Date(t).toLocaleString('en-US', { timeZone: TZ, ...o });
const LEVEL = {
  normal: ['Flying normally', '--good', 'ok'], learning: ['Flying', '--good', 'ok'], reduced: ['Reduced', '--warning', 'down'],
  sharp: ['Sharp drop', '--serious', 'down'], halted: ['Halted', '--critical', 'stop'], ceased: ['Ceased', '--critical', 'stop'],
  unknown: ['Not enough data', '--ink2', 'q'], stale: ['Data out of date', '--ink2', 'q'],
  banned: ['Suspended', '--critical', 'stop'], afterban: ['Not yet resumed', '--warning', 'down'],
};

// Notices read directly from the notice system, plus any from news reports that it doesn't already cover.
export function bansFrom(news, feed, now) {
  const T = Date.parse, key = (n) => n.zone || JSON.stringify(n.ring || n.id), next = new Map();
  for (const n of [...(feed.notices || [])].sort((a, b) => a.start.localeCompare(b.start))) if (n.bars || !next.has(n.id + key(n)) && T(n.end) > now) next.set(n.bars ? n.id : n.id + key(n), { ...n, direct: true });
  const direct = [...next.values()];
  const extra = (news.notices || []).filter((n) => !direct.some((d) => d.bars && d.id === n.id)
    && !direct.some((d) => !d.standing && n.zone && d.zone === n.zone && T(d.start) < T(n.end) && T(n.start) < T(d.end)));
  return [...direct, ...extra].filter((n) => n.level === 'closed' && n.bars === 'havana');
}
export function banNow(bans, lastLanding, now) {
  const by = (a, b) => b.end.localeCompare(a.end), on = bans.filter((n) => Date.parse(n.start) <= now && now < Date.parse(n.end)).sort(by)[0];
  if (on) return { ...on, active: true };
  const last = bans.filter((n) => Date.parse(n.end) <= now).sort(by)[0];
  return last && !(lastLanding && Date.parse(lastLanding.t) > Date.parse(last.start)) ? { ...last, active: false } : null;
}
function latestEvent(events) {
  // An entry without a time keeps its place in the file: just after the timed entry before it.
  let day = '', at = '';
  const e = events.map((e, i) => { if (e.date !== day) at = ''; day = e.date; at = e.time || at; return { ...e, at, i }; })
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || b.i - a.i)[0];
  if (!e) return null;
  const d = new Date(e.date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  return { label: e.label, when: d + (e.time ? `, ${e.approx ? 'about ' : ''}${time(e.time, { hour: 'numeric', minute: '2-digit' })} ET` : ''), basis: e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media' };
}

export default {
  name: 'Cuba SITREP',
  about: 'US–Cuba flights, airspace, alerts and events',
  // The first address that answers is used, for both the data and the link.
  sites: ['https://cuba.monitoringsituations.xyz/', 'https://0xc0le.github.io/cuba-flight-tracker/'],
  // The first three are required: without them the card can't tell whether a ban is in force.
  files: ['data/summary.json', 'data/notams.json', 'notices.json'],
  optional: ['events.json'],
  view([S, feed, news, events], now) {
    const s = S.status, age = (now - Date.parse(S.asOf)) / H, B = banNow(bansFrom(news, feed, now), s.lastLanding, now);
    const known = ['halted', 'ceased'].includes(s.level) && age <= 14;
    const key = B?.active ? 'banned' : B && !known ? 'afterban' : age > 14 ? 'stale' : s.level;
    const [label, color, icon] = LEVEL[key] || LEVEL.unknown;
    const why = {
      banned: () => `The FAA has barred US airlines from Cuban airspace until ${time(B.end)} ET. It can be extended or lifted early.`,
      afterban: () => `The FAA ban on US airlines ${B.lifted ? 'was lifted by' : B.direct ? 'ended' : 'was due to end'} ${time(B.end)} ET. No US landing in Havana has been recorded since it began.`,
      stale: () => `The last successful update was ${Math.floor(age)} hours ago, so it isn’t known whether flights are still operating.`,
    }[key]?.() ?? s.reason;
    return { what: 'US–Havana flights', label, color, icon, why, asOf: `Flight data through ${time(S.asOf)} ET`, latest: events ? latestEvent(events) : null };
  },
};

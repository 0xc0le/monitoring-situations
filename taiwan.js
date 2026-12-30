// The Taiwan card. These status rules mirror status.js in taiwan-tracker. If they change there, change them here too.
const TZ = 'America/New_York', H = 3600e3;
const time = (t, o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) => new Date(t).toLocaleString('en-US', { timeZone: TZ, ...o });
const day = (d, o = { month: 'short', day: 'numeric' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const LEVEL = {
  none: ['No major operation', '--good', 'ok'], pressure: ['Pressure operation', '--warning', 'alert'], drill: ['Major drill', '--serious', 'alert'],
  blockade: ['Blockade', '--critical', 'stop'], conflict: ['Under attack', '--critical', 'stop'],
};
function status(s, now = Date.now()) {
  const age = (now - Date.parse(s.checked)) / H, known = LEVEL[s.level];
  if (!known || !(age < 14)) return { label: 'Not checked recently', color: '--ink2', icon: 'q', why: `The situation was last checked ${time(s.checked)} ET, so it may have changed.${known ? ` Last known status: ${known[0].toLowerCase()}.` : ''}` };
  return { label: known[0], color: known[1], icon: known[2], why: s.summary, url: s.url };
}
function latest(events) {
  let d = '', at = '';
  return events.map((e, i) => { if (e.date !== d) at = ''; d = e.date; at = e.time || at; return { ...e, at, i }; }).sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || b.i - a.i);
}

export default {
  name: 'Taiwan SITREP',
  about: 'Chinese military activity, events and odds',
  link: 'https://taiwan.monitoringsituations.xyz/',
  // Read straight from the repo first, so hourly updates show without waiting for the site to republish.
  sites: ['https://raw.githubusercontent.com/0xc0le/taiwan-tracker/main/', 'https://taiwan.monitoringsituations.xyz/'],
  files: ['situation.json'],
  optional: ['events.json', 'data/activity.json'],
  view([s, events, act], now) {
    const v = status(s, now), e = events?.length ? latest(events)[0] : null, r = act?.rows?.at(-1);
    return { ...v, asOf: r ? `Taiwan’s report for ${day(r[0])}: ${r[1]} aircraft, ${r[3] ?? '–'} navy ships` : `Checked ${time(s.checked)} ET`,
      latest: e && { label: e.label, when: day(e.date) + (e.time ? `, ${time(e.time, { hour: 'numeric', minute: '2-digit' })} ET` : ''), basis: e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media' } };
  },
};

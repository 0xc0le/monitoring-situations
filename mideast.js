// The Middle East card. These status rules mirror status.js in mideast-tracker. If they change there, change them here too.
const TZ = 'America/New_York', H = 3600e3;
const time = (t, o = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) => new Date(t).toLocaleString('en-US', { timeZone: TZ, ...o });
const day = (d, o = { month: 'short', day: 'numeric' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const LEVEL = {
  calm: ['No active fighting', '--good', 'ok'], tense: ['Tense', '--warning', 'alert'], attacks: ['Limited attacks', '--serious', 'alert'], war: ['Open conflict', '--critical', 'stop'],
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
  name: 'Middle East SITREP',
  about: 'Iran, Israel and the wider region',
  link: 'https://middleeast.monitoringsituations.xyz/',
  sites: ['https://raw.githubusercontent.com/0xc0le/mideast-tracker/main/', 'https://middleeast.monitoringsituations.xyz/'],
  files: ['situation.json'],
  optional: ['events.json'],
  view([s, events], now) {
    const v = status(s, now), e = events?.length ? latest(events)[0] : null;
    return { ...v, asOf: `Checked ${time(s.checked)} ET`,
      latest: e && { label: e.label, when: day(e.date) + (e.time ? `, ${time(e.time, { hour: 'numeric', minute: '2-digit' })} ET` : ''), basis: e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media' } };
  },
};

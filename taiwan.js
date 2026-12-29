// The Taiwan card. Its rules live with the page, in taiwan/status.js.
import { DATA, status, latest, day, time } from './taiwan/status.js';
export default {
  name: 'Taiwan SITREP',
  about: 'Chinese military activity, events and odds',
  link: new URL('./taiwan/', import.meta.url).href,
  sites: DATA,
  files: ['situation.json'],
  optional: ['events.json', 'data/activity.json'],
  view([s, events, act], now) {
    const v = status(s, now), e = events?.length ? latest(events)[0] : null, r = act?.rows?.at(-1);
    return { ...v, asOf: r ? `Taiwan’s report for ${day(r[0])}: ${r[1]} aircraft, ${r[3] ?? '–'} navy ships` : `Checked ${time(s.checked)} ET`,
      latest: e && { label: e.label, when: day(e.date) + (e.time ? `, ${time(e.time, { hour: 'numeric', minute: '2-digit' })} ET` : ''), basis: e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media' } };
  },
};

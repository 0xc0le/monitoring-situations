// Decides what is worth an alert. facts() reduces each tracker's data to a few values; changes() compares them with what was last announced.
import { bansFrom } from '../cuba.js';
const H = 3600e3, T = Date.parse;
const et = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
const CUBA = 'https://cuba.monitoringsituations.xyz', TAIWAN = 'https://taiwan.monitoringsituations.xyz';
const ADVICE = { 1: 'Exercise normal precautions', 2: 'Exercise increased caution', 3: 'Reconsider travel', 4: 'Do not travel' };
const LEVEL = { none: 'No major operation', pressure: 'Pressure operation', drill: 'Major drill', blockade: 'Blockade', conflict: 'Under attack' };

export function cubaFacts({ summary, notams, notices, strikes, alerts }, now) {
  const last = bansFrom(notices, notams, now).sort((a, b) => b.end.localeCompare(a.end))[0];
  const staff = alerts?.embassyStaff;
  return {
    // over is only true once the notices were read again after the end time, so an extension isn't missed.
    ban: last ? { start: last.start, end: last.end, over: T(last.end) <= now && T(notams.checked) > T(last.end), lifted: !!last.lifted } : null,
    landing: summary.status?.lastLanding || null,
    strikes: (strikes?.strikes || []).filter((q) => q.place && T(q.time || q.date + 'T05:00:00Z') <= now && now - T(q.time || q.date) < 4 * 24 * H),
    advice: ADVICE[alerts?.advisory?.level] ? alerts.advisory.level : null,
    staff: ['none found', 'authorized departure', 'ordered departure'].includes(staff) ? staff : null,
  };
}
export function taiwanFacts({ situation }, now) {
  const s = situation, fresh = now - T(s.checked) < 14 * H;
  return { level: fresh && LEVEL[s.level] ? s.level : null, summary: s.summary, url: s.url, advice: ADVICE[s.advisory?.level] ? s.advisory.level : null };
}

// The same strike can be corrected later: a small move or time change is not a new strike.
const sameStrike = (a, b) => a.date === b.date && Math.abs(a.lat - b.lat) < .1 && Math.abs(a.lon - b.lon) < .1 && !(a.time && b.time && Math.abs(T(a.time) - T(b.time)) > 3 * H);
const slim = ({ date, time, lat, lon }) => ({ date, time, lat, lon });

// Each change is { text, next }: next is the state to save once the text has been posted. A missing text means save quietly.
export function cubaChanges(was, f) {
  const out = []; let s = { ...was };
  const step = (patch, text) => { s = { ...s, ...patch }; out.push({ text: text && `🇨🇺 CUBA: ${text}\n\n${CUBA}`, next: s }); };
  const b = f.ban, o = was.ban;
  if (b && !b.over && !b.lifted) {
    if (!o || o.over) { if (!o || T(b.end) > T(o.end)) step({ ban: b, resumed: false }, `The FAA has barred US airlines from Cuban airspace until ${et(b.end)}. It can be extended or lifted early.`); }
    else if (Math.abs(T(b.end) - T(o.end)) > 10 * 60e3) step({ ban: { ...b, start: o.start } }, `The FAA ban on US airlines in Cuban airspace has been ${T(b.end) > T(o.end) ? 'extended' : 'shortened'}. It now runs until ${et(b.end)}.`);
  } else if (b && b.over && o && !o.over) {
    step({ ban: { ...b, start: o.start } }, b.lifted ? `The FAA ban on US airlines in Cuban airspace was lifted at ${et(b.end)}. Airlines may still take time to resume flights.` : `The FAA ban on US airlines in Cuban airspace ended at ${et(b.end)}, and no extension was found at the latest check. Airlines may still take time to resume flights.`);
  }
  if (f.landing && s.ban && !s.resumed && T(f.landing.t) > T(s.ban.start)) step({ resumed: true }, `A US airline has landed in Havana for the first time since the FAA ban began: ${f.landing.carrier} ${f.landing.ident} from ${f.landing.from}, ${et(f.landing.t)}.`);
  for (const q of f.strikes) if (!(s.strikes || []).some((k) => sameStrike(k, q))) step({ strikes: [...(s.strikes || []), slim(q)].slice(-50) }, `${q.by || 'Reported strike'} confirmed at: ${q.place}${q.time ? `, ${q.approx ? 'about ' : ''}${et(q.time)}` : ''}. ${q.detail}\n\nSource: ${q.url}`);
  if (f.advice && f.advice !== was.advice) step({ advice: f.advice }, was.advice && `The US travel advisory for Cuba ${f.advice > was.advice ? 'was raised' : 'was lowered'} to Level ${f.advice} of 4: ${ADVICE[f.advice]}.`);
  if (f.staff && f.staff !== was.staff) step({ staff: f.staff }, was.staff && (f.staff === 'none found' ? null : `The US has ${f.staff === 'ordered departure' ? 'ordered embassy staff to leave Cuba' : 'authorized embassy staff to leave Cuba voluntarily'}.`));
  return out;
}
export function taiwanChanges(was, f) {
  const out = []; let s = { ...was };
  const step = (patch, text) => { s = { ...s, ...patch }; out.push({ text: text && `🇹🇼 TAIWAN: ${text}\n\n${TAIWAN}`, next: s }); };
  if (f.level && f.level !== was.level) step({ level: f.level }, was.level && `Status changed from “${LEVEL[was.level]}” to “${LEVEL[f.level]}”. ${f.summary}\n\nSource: ${f.url}`);
  if (f.advice && f.advice !== was.advice) step({ advice: f.advice }, was.advice && `The US travel advisory for Taiwan ${f.advice > was.advice ? 'was raised' : 'was lowered'} to Level ${f.advice} of 4: ${ADVICE[f.advice]}.`);
  return out;
}
// What is already public knowledge when alerts are switched on: saved without posting.
export const cubaStart = (f) => ({ ban: f.ban, resumed: !!(f.ban && f.landing && T(f.landing.t) > T(f.ban.start)), strikes: f.strikes.map(slim), advice: f.advice, staff: f.staff });
export const taiwanStart = (f) => ({ level: f.level, advice: f.advice });

// Decides what is worth an alert. facts() reduces each tracker's data to a few values; changes() compares them with what was last announced.
import { bansFrom } from '../cuba.js';
const H = 3600e3, T = Date.parse;
const et = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET';
const CUBA = 'https://cuba.monitoringsituations.xyz', TAIWAN = 'https://taiwan.monitoringsituations.xyz', MIDEAST = 'https://middleeast.monitoringsituations.xyz';
const ADVICE = { 1: 'Exercise normal precautions', 2: 'Exercise increased caution', 3: 'Reconsider travel', 4: 'Do not travel' };
const LEVEL = { none: 'No major operation', pressure: 'Pressure operation', drill: 'Major drill', blockade: 'Blockade', conflict: 'Under attack' };
const FRONT = { calm: 'No active fighting', tense: 'Tense', attacks: 'Limited attacks', war: 'Open conflict' };

// A ban on US airlines over part of Cuba that leaves Havana out: the one that ends last.
function smallerBan(news, feed, now) {
  const n = [...(news.notices || []), ...(feed.notices || [])].filter((x) => x.level === 'closed' && x.bars !== 'havana' && x.title && T(x.start) <= now + 24 * H).sort((a, b) => b.end.localeCompare(a.end))[0];
  return n ? { title: n.title, end: n.end, over: T(n.end) <= now && T(feed.checked) > T(n.end) && T(news.checked) > T(n.end) } : null;
}
// A current FAA prohibition that nobody has sorted yet. Until it is, don't say that a ban ended without a replacement.
const unsorted = (news, feed, now) => (feed.review || []).some((x) => x.location === 'KICZ' && /PROHIBIT/i.test(x.text) && T(x.end) > now && now - T(x.start) < 7 * 24 * H && ![...(news.notices || []), ...(feed.notices || [])].some((k) => k.id === x.id));

// Travel advice read from the State Department's feed comes first. The copy kept by hand is the fallback.
export function cubaFacts({ summary, notams, notices, strikes, alerts, events, travel }, now) {
  const last = bansFrom(notices, notams, now).sort((a, b) => b.end.localeCompare(a.end))[0];
  const T1 = travel?.places?.Cuba, level = T1?.level ?? alerts?.advisory?.level, staff = T1 && T1.staff !== 'none found' ? T1.staff : alerts?.embassyStaff, wait = unsorted(notices, notams, now), area = smallerBan(notices, notams, now);
  return {
    // over is only true once the notices were read again after the end time, so an extension isn't missed.
    ban: last ? { start: last.start, end: last.end, over: !wait && T(last.end) <= now && T(notams.checked) > T(last.end), lifted: !!last.lifted } : null,
    area: area && { ...area, over: area.over && !wait },
    landing: summary.status?.lastLanding || null,
    strikes: (strikes?.strikes || []).filter((q) => q.place && T(q.time || q.date + 'T05:00:00Z') <= now && now - T(q.time || q.date) < 4 * 24 * H),
    // Military and diplomatic timeline entries marked as major. Strikes, FAA bans and travel advisories have posts of their own.
    events: (events || []).filter((e) => e.major === true && ['military', 'diplomacy'].includes(e.kind) && e.label && e.detail && !/travel advisory/i.test(e.label) && now - T(e.date + 'T05:00:00Z') < 3 * 24 * H && T(e.date) <= now),
    advice: ADVICE[level] ? level : null,
    staff: ['none found', 'authorized departure', 'ordered departure'].includes(staff) ? staff : null,
  };
}
export function taiwanFacts({ situation, travel }, now) {
  const s = situation, level = travel?.places?.Taiwan?.level ?? s.advisory?.level, fresh = now - T(s.checked) < 14 * H;
  return { level: fresh && LEVEL[s.level] ? s.level : null, summary: s.summary, url: s.url, advice: ADVICE[level] ? level : null };
}
// Middle East: the headline status, each front's status and each country's US travel advisory level.
export function mideastFacts({ situation: s, travel, events }, now) {
  const fresh = now - T(s.checked) < 14 * H, ok = (x) => fresh && FRONT[x?.level];
  return {
    level: ok(s) ? s.level : null, summary: s.summary, url: s.url,
    // Timeline entries marked as major, because the status can't change again once it is at its highest.
    events: (events || []).filter((e) => e.major === true && e.label && e.detail && now - T(e.date + 'T00:00:00Z') < 3 * 24 * H && T(e.date) <= now + 4 * H),
    fronts: (s.fronts || []).filter(ok).map(({ id, name, level, summary, url }) => ({ id, name, level, summary, url })),
    advice: travel?.places ? Object.fromEntries(Object.entries(travel.places).filter(([, a]) => ADVICE[a.level]).map(([n, a]) => [n, a.level])) : Object.fromEntries(Object.entries(s.advisories?.levels || {}).flatMap(([l, c]) => ADVICE[l] ? c.map((n) => [n, +l]) : [])),
  };
}

// The same strike can be corrected later: a small move or time change is not a new strike.
const sameStrike = (a, b) => a.date === b.date && Math.abs(a.lat - b.lat) < .1 && Math.abs(a.lon - b.lon) < .1 && !(a.time && b.time && Math.abs(T(a.time) - T(b.time)) > 3 * H);
// An event can be reworded later: most of the same words on the same date is not a new event.
const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\d]{3,}/gu));
const sameEvent = (a, b) => { if (a.date !== b.date) return false; const x = words(a.label), y = words(b.label), n = [...x].filter((w) => y.has(w)).length; return n / Math.max(1, Math.min(x.size, y.size)) >= .6; };
const slim = ({ date, time, lat, lon }) => ({ date, time, lat, lon });

// Each change is { text, next }: next is the state to save once the text has been posted. A missing text means save quietly.
export function cubaChanges(was, f) {
  const out = []; let s = { ...was };
  const step = (patch, text) => { s = { ...s, ...patch }; out.push({ text: text && `🇨🇺 CUBA: ${text}\n\n${CUBA}`, next: s }); };
  const b = f.ban, o = was.ban, a = f.area, left = a && !a.over && T(a.end) > (o ? T(o.end) : 0) ? `${a.title} until ${et(a.end)}. That ban does not cover Havana.` : '';
  if (b && !b.over && !b.lifted) {
    if (!o || o.over) { if (!o || T(b.end) > T(o.end)) step({ ban: b, resumed: false }, `The FAA has barred US airlines from Cuban airspace until ${et(b.end)}. It can be extended or lifted early.`); }
    else if (Math.abs(T(b.end) - T(o.end)) > 10 * 60e3) step({ ban: { ...b, start: o.start } }, `The FAA ban on US airlines in Cuban airspace has been ${T(b.end) > T(o.end) ? 'extended' : 'shortened'}. It now runs until ${et(b.end)}.`);
  } else if (b && b.over && o && !o.over) {
    if (left) step({ ban: { ...b, start: o.start }, area: a }, `The FAA has narrowed its ban. The one on all Cuban airspace ${b.lifted ? 'was lifted' : 'ended'} ${et(b.end)}, but a smaller one remains: ${left}`);
    else step({ ban: { ...b, start: o.start } }, b.lifted ? `The FAA ban on US airlines in Cuban airspace was lifted ${et(b.end)}. Airlines may still take time to resume flights.` : `The FAA ban on US airlines in Cuban airspace ended ${et(b.end)}, and no extension was found at the latest check. Airlines may still take time to resume flights.`);
  }
  const p = s.area;
  if (a && !a.over && !(b && !b.over)) {       // while Havana is barred too, the wider ban is the news
    if (!p || p.over) step({ area: a }, `The FAA has a smaller ban in place: ${left || `${a.title} until ${et(a.end)}.`}`);
    else if (p.title !== a.title) step({ area: a }, `The FAA has changed its smaller ban. Now: ${a.title} until ${et(a.end)}. It does not cover Havana.`);
    else if (Math.abs(T(a.end) - T(p.end)) > 10 * 60e3) step({ area: a }, `The FAA’s smaller ban has been ${T(a.end) > T(p.end) ? 'extended' : 'shortened'}: ${a.title} until ${et(a.end)}. It does not cover Havana.`);
  } else if (a?.over && p && !p.over) step({ area: a }, b && !b.over ? null : `The FAA’s smaller ban ended ${et(a.end)}, and no extension was found at the latest check. It was: ${a.title}.`);
  if (f.landing && s.ban && !s.resumed && T(f.landing.t) > T(s.ban.start)) step({ resumed: true }, `A US airline has landed in Havana for the first time since the FAA ban began: ${f.landing.carrier} ${f.landing.ident} from ${f.landing.from}, ${et(f.landing.t)}.`);
  for (const q of f.strikes) if (!(s.strikes || []).some((k) => sameStrike(k, q))) step({ strikes: [...(s.strikes || []), slim(q)].slice(-50) }, `${q.by || 'Reported strike'} confirmed at: ${q.place}${q.time ? `, ${q.approx ? 'about ' : ''}${et(q.time)}` : ''}. ${q.detail}\n\nSource: ${q.url}`);
  for (const e of f.events) if (!(s.events || []).some((k) => sameEvent(k, e))) step({ events: [...(s.events || []), { date: e.date, label: e.label }].slice(-60) }, `${e.label}. ${e.detail}\n\n${e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media'}. Source: ${e.url}`);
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
const RANK = { calm: 0, tense: 1, attacks: 2, war: 3 };
export function mideastChanges(was, f) {
  const out = []; let s = { ...was };
  const step = (patch, text) => { s = { ...s, ...patch }; out.push({ text: text && `🌍 MIDDLE EAST: ${text}\n\n${MIDEAST}`, next: s }); };
  if (f.level && f.level !== was.level) step({ level: f.level }, was.level && `Status between Iran, the US and Israel changed from “${FRONT[was.level]}” to “${FRONT[f.level]}”. ${f.summary}\n\nSource: ${f.url}`);
  // A front posts only when it reaches or leaves open conflict. Smaller changes are saved quietly.
  for (const q of f.fronts) { const o = was.fronts?.[q.id]; if (o !== q.level) step({ fronts: { ...s.fronts, [q.id]: q.level } }, o && (q.level === 'war' || o === 'war') && `${q.name}: status ${RANK[q.level] > RANK[o] ? 'raised' : 'lowered'} from “${FRONT[o]}” to “${FRONT[q.level]}”. ${q.summary}\n\nSource: ${q.url}`); }
  for (const e of f.events || []) if (!(s.events || []).some((k) => sameEvent(k, e))) step({ events: [...(s.events || []), { date: e.date, label: e.label }].slice(-60) }, `${e.label}. ${e.detail}\n\n${e.basis === 'official' ? 'Officially confirmed' : 'Reported by news media'}. Source: ${e.url}`);
  for (const dir of [1, -1]) {
    const c = Object.entries(f.advice).filter(([n, l]) => was.advice?.[n] && Math.sign(l - was.advice[n]) === dir);
    if (c.length) step({ advice: { ...s.advice, ...Object.fromEntries(c) } }, `US travel advisories ${dir > 0 ? 'raised' : 'lowered'}: ${c.map(([n, l]) => `${n} to Level ${l} of 4 (${ADVICE[l].toLowerCase()})`).join(', ')}.`);
  }
  const fresh = Object.entries(f.advice).filter(([n]) => !was.advice?.[n]); if (fresh.length) step({ advice: { ...s.advice, ...Object.fromEntries(fresh) } }, null);
  return out;
}
// What is already public knowledge when alerts are switched on: saved without posting.
export const cubaStart = (f) => ({ ban: f.ban, area: f.area, resumed: !!(f.ban && f.landing && T(f.landing.t) > T(f.ban.start)), strikes: f.strikes.map(slim), events: f.events.map(({ date, label }) => ({ date, label })), advice: f.advice, staff: f.staff });
export const taiwanStart = (f) => ({ level: f.level, advice: f.advice });
export const mideastStart = (f) => ({ level: f.level, fronts: Object.fromEntries(f.fronts.map((q) => [q.id, q.level])), advice: f.advice });

import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import fs from 'node:fs/promises'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process';
import { cubaFacts, cubaChanges, cubaStart, taiwanFacts, taiwanChanges } from '../alerts/rules.js';
const at = Date.parse, ban = (id, start, end, o) => ({ id, zone: 'MUFH', level: 'closed', bars: 'havana', start, end, ...o });
const A = ban('A60', '2026-12-28T14:35:00Z', '2026-12-29T14:00:00Z');
const data = (o = {}) => ({ summary: { status: { lastLanding: o.landing || { t: '2026-12-27T22:49:00Z', ident: 'AA252', carrier: 'American', from: 'MIA' } } }, notams: { checked: o.checked, notices: o.bans || [A] }, notices: { notices: [] }, strikes: { strikes: o.strikes || [] }, alerts: { embassyStaff: o.staff || 'none found', advisory: { level: o.advice || 2 } } });
const run = (was, now, o) => { const c = cubaChanges(was, cubaFacts(data({ checked: now, ...o }), at(now))); return [c.filter((x) => x.text).map((x) => x.text), c.at(-1)?.next || was]; };
const start = cubaStart(cubaFacts(data({ checked: '2026-12-29T04:00:00Z' }), at('2026-12-29T04:00:00Z')));

test('ban: quiet while unchanged, one alert when extended, none on repeat', () => {
  assert.deepEqual(run(start, '2026-12-29T05:00:00Z')[0], []);
  const B = ban('A61', '2026-12-29T13:00:00Z', '2026-12-30T14:00:00Z'), [t, s] = run(start, '2026-12-29T13:30:00Z', { bans: [A, B] });
  assert.equal(t.length, 1); assert.match(t[0], /extended.*Wed, Dec 30, 9:00 AM ET/); assert.deepEqual(run(s, '2026-12-29T13:45:00Z', { bans: [A, B] })[0], []);
});
test('ban end waits for a fresh check, then a landing is announced once', () => {
  assert.deepEqual(run(start, '2026-12-29T14:10:00Z', { checked: '2026-12-29T13:00:00Z' })[0], []);
  const [t, s] = run(start, '2026-12-29T15:10:00Z'); assert.equal(t.length, 1); assert.match(t[0], /ended.*no extension/);
  const landing = { t: '2026-12-29T21:05:00Z', ident: 'AA252', carrier: 'American', from: 'MIA' }, [u, v] = run(s, '2026-12-29T21:20:00Z', { landing });
  assert.equal(u.length, 1); assert.match(u[0], /first time since/); assert.deepEqual(run(v, '2026-12-29T22:20:00Z', { landing })[0], []);
  const C = ban('A70', '2026-12-30T05:00:00Z', '2026-12-31T05:00:00Z'), [w, x] = run(v, '2026-12-30T05:20:00Z', { landing, bans: [A, C] });
  assert.equal(w.length, 1); assert.match(w[0], /has barred/); assert.equal(x.resumed, false);
});
test('extension seen only after the old end time reads as a new ban, not a repeat', () => {
  const [, s] = run(start, '2026-12-29T15:10:00Z'), B = ban('A61', '2026-12-29T14:00:00Z', '2026-12-30T14:00:00Z'), [t] = run(s, '2026-12-29T15:40:00Z', { bans: [A, B] });
  assert.equal(t.length, 1); assert.match(t[0], /has barred.*Dec 30/);
});
test('a ban narrowed to part of Cuba is announced, extended and ended', () => {
  const part = (id, s, e, title = 'US airlines barred from eastern Cuba') => ({ id, title, ring: [[0, 0]], level: 'closed', start: s, end: e }), P = part('A62', '2026-12-29T13:43:00Z', '2026-12-30T19:00:00Z');
  const go = (was, now, small, review = []) => { const d = data({ checked: now }); d.notices = { checked: now, notices: small }; d.notams.review = review; const c = cubaChanges(was, cubaFacts(d, at(now))); return [c.filter((x) => x.text).map((x) => x.text), c.at(-1)?.next || was]; };
  const [t, s] = go(start, '2026-12-29T14:20:00Z', [P]); assert.equal(t.length, 1); assert.match(t[0], /narrowed.*ended Tue, Dec 29, 9:00 AM ET.*eastern Cuba until Wed, Dec 30, 2:00 PM ET.*not cover Havana/); assert.deepEqual(go(s, '2026-12-29T14:35:00Z', [P])[0], []);
  // Added after the end of the wider ban was already announced
  const late = run(start, '2026-12-29T15:10:00Z')[1], [u] = go(late, '2026-12-29T15:20:00Z', [P]); assert.equal(u.length, 1); assert.match(u[0], /smaller ban in place: US airlines barred from eastern Cuba/);
  const [v, w] = go(s, '2026-12-30T18:00:00Z', [P, part('A63', '2026-12-30T17:00:00Z', '2026-12-31T19:00:00Z')]); assert.equal(v.length, 1); assert.match(v[0], /extended.*Dec 31/);
  assert.match(go(s, '2026-12-30T19:20:00Z', [P])[0][0], /smaller ban ended Wed, Dec 30/); assert.deepEqual(go(w, '2026-12-30T19:20:00Z', [P, part('A63', '2026-12-30T17:00:00Z', '2026-12-31T19:00:00Z')])[0], []);
  // A new FAA prohibition that is not sorted yet holds back "no extension was found"
  const R = [{ id: 'A62', location: 'KICZ', start: P.start, end: P.end, text: 'PROHIBITED FROM OPERATING' }]; assert.deepEqual(go(start, '2026-12-29T14:20:00Z', [], R)[0], []); assert.equal(go(start, '2026-12-29T14:20:00Z', [P], R)[0].length, 1);
});
test('strikes: new one alerts, a correction does not', () => {
  const q = { place: 'Shipyard', date: '2026-12-29', time: '2026-12-29T07:00:00Z', lat: 23.14, lon: -82.34, by: 'US airstrike', detail: 'Hit.', url: 'https://x.test' };
  const [t, s] = run(start, '2026-12-29T08:00:00Z', { strikes: [q] }); assert.equal(t.length, 1); assert.match(t[0], /US airstrike confirmed at: Shipyard/);
  assert.deepEqual(run(s, '2026-12-29T09:00:00Z', { strikes: [{ ...q, place: 'Shipyard, Havana', time: '2026-12-29T07:10:00Z', lat: 23.15 }] })[0], []);
  assert.equal(run(s, '2026-12-29T13:00:00Z', { strikes: [q, { ...q, time: '2026-12-29T12:00:00Z' }] })[0].length, 1);
});
test('major military and diplomatic events post once; flights and minor events never', () => {
  const now = '2026-12-29T20:00:00Z', e = (label, o) => ({ date: '2026-12-29', kind: 'diplomacy', basis: 'official', major: true, label, detail: 'What happened.', url: 'https://x.test', ...o });
  const go = (was, events) => { const c = cubaChanges(was, cubaFacts({ ...data({ checked: '2026-12-29T13:00:00Z' }), events }, at(now))); return [c.filter((x) => x.text).map((x) => x.text), c.at(-1)?.next || was]; };
  const [t, s] = go(start, [e('US and Cuba open direct talks'), e('Warship moves', { kind: 'military', basis: 'reported' }), e('American pauses flights', { kind: 'flights' }), e('Leaders speak by phone', { major: undefined }), e('US raises Cuba travel advisory to Level 4'), e('Old news', { date: '2026-12-20' })]);
  assert.equal(t.length, 2); assert.match(t[0], /CUBA: US and Cuba open direct talks\. What happened\.\n\nOfficially confirmed\. Source/); assert.match(t[1], /Reported by news media/);
  assert.deepEqual(go(s, [e('US and Cuba open direct talks in Mexico'), e('Warship moves', { kind: 'military' })])[0], []); assert.equal(go(s, [e('Cuba expels US envoy')])[0].length, 1);
});
test('the State Department feed comes before the copy kept by hand', async () => {
  const { mideastFacts } = await import('../alerts/rules.js'), n = '2026-12-29T08:00:00Z', travel = { places: { Cuba: { level: 4, staff: 'ordered departure' }, Taiwan: { level: 2 }, Iran: { level: 4 } } };
  const c = cubaFacts({ ...data({ checked: n, advice: 3 }), travel }, at(n)); assert.deepEqual([c.advice, c.staff], [4, 'ordered departure']);
  assert.equal(taiwanFacts({ situation: { level: 'none', checked: n, advisory: { level: 1 } }, travel }, at(n)).advice, 2); assert.equal(mideastFacts({ situation: { level: 'tense', checked: n }, travel }, at(n)).advice.Iran, 4);
});
test('advisory and embassy', () => {
  const [t] = run(start, '2026-12-29T08:00:00Z', { advice: 4, staff: 'ordered departure' }); assert.equal(t.length, 2); assert.match(t[0], /raised to Level 4 of 4: Do not travel/); assert.match(t[1], /ordered embassy staff/);
});
test('Taiwan: status change alerts, stale or unknown status does not', () => {
  const now = at('2026-12-29T08:00:00Z'), s = (level, checked = '2026-12-29T07:00:00Z', a = 1) => taiwanFacts({ situation: { level, checked, summary: 'China declares a drill.', url: 'https://x.test', advisory: { level: a } } }, now), was = { level: 'none', advice: 1 };
  assert.deepEqual(taiwanChanges(was, s('none')), []); assert.deepEqual(taiwanChanges(was, s('drill', '2026-12-28T07:00:00Z')), []); assert.deepEqual(taiwanChanges(was, s('boom')), []);
  assert.match(taiwanChanges(was, s('drill'))[0].text, /from “No major operation” to “Major drill”\. China declares/);
});
test('sending: welcome once, no repeats, retries after a refusal, never leaks the token', async () => {
  const posts = []; let refuse = false, level = 'none', drop = 0;
  const srv = http.createServer((q, r) => {
    if (q.url.startsWith('/bot')) { let b = ''; q.on('data', (d) => b += d).on('end', () => { if (drop) { drop--; return q.socket.destroy(); } if (refuse) { r.writeHead(403); return r.end(`{"ok":false,"description":"bad token SECRET123"}`); } posts.push(JSON.parse(b)); r.end('{"ok":true}'); }); return; }
    const now = new Date().toISOString(), d = data({ checked: now, bans: [] }), f = q.url.split('/').at(-1);
    r.end(JSON.stringify(f === 'situation.json' ? { level, checked: now, summary: 'S.', url: 'https://x.test', advisory: { level: 1 } } : { 'summary.json': d.summary, 'notams.json': d.notams, 'notices.json': d.notices, 'strikes.json': d.strikes, 'alerts.json': d.alerts, 'events.json': [] }[f]));
  });
  await new Promise((r) => srv.listen(0, r)); const b = `http://localhost:${srv.address().port}`, dir = await fs.mkdtemp(path.join(os.tmpdir(), 'al-'));
  const go = (env = {}) => new Promise((r) => execFile(process.execPath, [new URL('../alerts/send.js', import.meta.url).pathname], { env: { ...process.env, ALERTS_DIR: dir, RAW_BASE: b, TELEGRAM_BASE: b, TELEGRAM_BOT_TOKEN: 'SECRET123', NO_WATCH: '1', RETRY_MS: '5', ...env } }, (e, o, x) => r([e?.code || 0, o + x])));
  await fs.writeFile(dir + '/config.json', '{"channel":""}'); assert.equal((await go())[0], 0); assert.equal(posts.length, 0);
  await fs.writeFile(dir + '/config.json', '{"channel":"testchan"}'); assert.equal((await go({ TELEGRAM_BOT_TOKEN: '' }))[0], 0); assert.equal(posts.length, 0);
  await go(); assert.equal(posts.length, 1); assert.equal(posts[0].chat_id, '@testchan'); assert.match(posts[0].text, /Alerts are on/);
  await go(); assert.equal(posts.length, 1);
  level = 'drill'; refuse = true; const [code, out] = await go(); assert.equal(code, 1); assert.ok(!out.includes('SECRET123')); assert.match(out, /refused/);
  refuse = false; drop = 4; assert.equal((await go())[0], 1); assert.equal(posts.length, 1); drop = 2; assert.equal((await go())[0], 0); assert.equal(posts.length, 2); assert.match(posts[1].text, /TAIWAN/); await go(); assert.equal(posts.length, 2);
  await fs.writeFile(dir + '/state.json', '{broken'); assert.equal((await go())[0], 1); assert.equal(posts.length, 2); srv.close();
});
test('Middle East: headline, open conflict on a front and travel advice', async () => {
  const { mideastFacts, mideastChanges, mideastStart } = await import('../alerts/rules.js'), now = Date.parse('2026-12-29T21:00:00Z');
  const f = (level, yemen, iraq, levels, checked = '2026-12-29T20:00:00Z') => mideastFacts({ situation: { level, checked, summary: 'S.', url: 'https://x.test', fronts: [{ id: 'yemen', name: 'Yemen', level: yemen, summary: 'Y.', url: 'https://y.test' }, { id: 'iraq', name: 'Iraq', level: iraq, summary: 'I.', url: 'https://i.test' }], advisories: { levels } } }, now);
  const a = { 4: ['Iran'], 3: ['Israel', 'Oman'] }, was = mideastStart(f('attacks', 'war', 'tense', a)), texts = (x) => mideastChanges(was, x).map((c) => c.text).filter(Boolean);
  assert.deepEqual(mideastChanges(was, f('attacks', 'war', 'tense', a)), []); assert.deepEqual(texts(f('war', 'attacks', 'war', a, '2026-12-28T01:00:00Z')), []);
  assert.deepEqual(texts(f('attacks', 'war', 'attacks', a)), []); assert.match(texts(f('war', 'war', 'tense', a))[0], /“Limited attacks” to “Open conflict”/);
  assert.match(texts(f('attacks', 'attacks', 'tense', a))[0], /Yemen: status lowered/);
  const c = mideastChanges(was, f('attacks', 'war', 'tense', { 4: ['Iran', 'Israel', 'Oman'], 2: ['Egypt'] })); assert.equal(c.filter((x) => x.text).length, 1); assert.match(c[0].text, /raised: Israel to Level 4 of 4 \(do not travel\), Oman/); assert.equal(c.at(-1).next.advice.Egypt, 2);
});

test('headline watch: real event wording counts, talk and background do not', async () => {
  const { topicsOf: k } = await import('../alerts/watch.js');
  for (const [t, id] of [['US launches new strikes against Iran after leaders talk, escalating pressure', 'iran-struck'], ['U.S. and Israel strike Iran', 'iran-struck'], ['The U.S. and Israel have launched new strikes against Iran', 'iran-struck'], ['US and Israel launch major new round of strikes on Iran, raising prospect of disruption', 'iran-struck'], ['Explosions heard in Tehran', 'iran-struck'], ['Trump confirms US strikes on Iran', 'iran-struck'], ['US and Israeli strikes on Iran under way', 'iran-struck'], ['Iran fires ballistic missiles at Israel after strikes', 'iran-israel'], ['Iran launches drones at Kuwait', 'iran-gulf'], ['Iran and US agree to ceasefire', 'iran-truce'], ['Khamenei killed in strike, state TV says', 'iran-leader'], ['US launches strikes on Cuban drone sites near Havana', 'cuba-struck'], ['China launches large-scale drills around Taiwan', 'taiwan'], ['China imposes blockade on Taiwan', 'taiwan']]) assert.ok(k(t).includes(id), t);
  for (const t of ['Trump weighs new attacks on Iran', 'US denies carrying out strikes in Iran', 'Iran warns of response if US attacks', 'US strikes Iran-backed militia in Iraq', 'What US strikes on Iran mean for oil', 'World leaders condemn Trump strike on Cuba', 'Home footage captures US strike on Cuba', 'Cuban leader makes first address since US attack', 'Days after US strikes Havana, Cubans enter 2027 with trepidation', 'Iran vows revenge', 'Trump invokes old law after US strikes on Cuba draw criticism', 'Experts challenge claims about Cuba drones after US strike', 'Xi renews Taiwan reunification push', 'Iran says revenge for Khamenei killing is certain', 'Russia and Ukraine begin ceasefire', 'US launches probe into Iran oil sales', 'Iran launches satellite', 'How the US strikes on Iran unfolded']) assert.deepEqual(k(t), [], t);
});
test('headline watch: two outlets are needed, it posts once, and again only after a quiet spell', async () => {
  const { watchChanges: w, itemsOf } = await import('../alerts/watch.js'), now = at('2027-01-01T23:05:00Z'), item = (title, h = .2) => ({ title, url: 'https://n.test/a', at: now - h * 3600e3 }), T = 'US launches strikes on Iran';
  const f = (...l) => l.map(([name, ...items]) => ({ name, items })), base = { seen: {} };
  assert.equal(w(base, f(['A', item(T)], ['A', item(T)]), now).out.length, 0); assert.equal(w(base, f(['A', item(T)], ['B', item(T, 5)]), now).out.length, 0);
  const r = w(base, f(['A', item(T)], ['B', item(T)]), now); assert.equal(r.out.length, 1); assert.match(r.out[0].text, /EARLY REPORT.*US or Israeli strikes on Iran\.\n\nReported by A and B\..*not been checked/s);
  assert.equal(w(r.next, f(['A', item(T)], ['B', item(T)]), now + 900e3).out.length, 0); assert.equal(w(r.next, f(['A', { ...item(T), at: now + 13 * 3600e3 }], ['B', { ...item(T), at: now + 13 * 3600e3 }]), now + 13.1 * 3600e3).out.length, 1);
  const s = w(undefined, f(['A', item(T)]), now); assert.equal(s.out[0].text, null); assert.ok(s.next.seen['iran-struck']);
  assert.deepEqual(itemsOf('<item><title><![CDATA[U.S. strikes &amp; more]]></title><link>https://n.test/a?x=1&amp;y=2</link><pubDate>Fri, 01 Jan 2027 17:59:50 -0500</pubDate></item>'), [{ title: 'US strikes & more', url: 'https://n.test/a?x=1&y=2', at: at('2027-01-01T22:59:50Z') }]);
});
test('Middle East: major events post once even when the status cannot rise further', async () => {
  const { mideastFacts, mideastChanges } = await import('../alerts/rules.js'), now = at('2027-01-02T12:00:00Z'), e = { date: '2027-01-02', major: true, basis: 'official', label: 'Iran attacks Kuwait', detail: 'Kuwait says so.', url: 'https://x.test' }, was = { level: 'war', fronts: {}, advice: {} };
  const f = (events) => mideastFacts({ situation: { level: 'war', checked: '2027-01-02T11:00:00Z' }, events }, now), c = mideastChanges(was, f([e, { ...e, label: 'Minor thing', major: undefined }]));
  assert.equal(c.length, 1); assert.match(c[0].text, /MIDDLE EAST: Iran attacks Kuwait\. Kuwait says so\./); assert.equal(mideastChanges(c[0].next, f([{ ...e, label: 'Iran attacks Kuwait base' }])).length, 0);
});

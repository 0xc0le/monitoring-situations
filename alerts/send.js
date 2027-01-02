// Posts alerts to the Telegram channel in config.json. Needs the secret TELEGRAM_BOT_TOKEN. Remembers what it has posted in state.json.
// Started every 15 minutes by the cuba-planes Worker on Cloudflare, with the GitHub timer as a backup.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cubaFacts, cubaChanges, cubaStart, taiwanFacts, taiwanChanges, taiwanStart, mideastFacts, mideastChanges, mideastStart } from './rules.js';
import { readFeeds, watchChanges } from './watch.js';

const here = (f) => process.env.ALERTS_DIR ? `${process.env.ALERTS_DIR}/${f}` : fileURLToPath(new URL(f, import.meta.url));
const RAW = process.env.RAW_BASE || 'https://raw.githubusercontent.com/0xc0le', API = process.env.TELEGRAM_BASE || 'https://api.telegram.org', TOKEN = (process.env.TELEGRAM_BOT_TOKEN || '').trim(), MAX = 6;
const read = (f) => fs.readFile(here(f), 'utf8').then(JSON.parse);
const maybe = (u) => get(u).catch(() => null);
const get = async (u) => { const r = await fetch(`${RAW}/${u}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); };

// Tries up to four times, because one dropped connection must not hold an alert back until the next run.
const WAIT = +(process.env.RETRY_MS ?? 4000);
async function post(chat, text) {
  for (let i = 1; ; i++) {
    let r, d, wait = WAIT * i;
    try { r = await fetch(`${API}/bot${TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }), signal: AbortSignal.timeout(20000) }); d = await r.json(); }
    catch { d = null; }       // the original error can contain the token, so it is never shown
    if (d?.ok) return;
    const busy = r?.status === 429, again = !d || busy || r.status >= 500;
    if (busy) wait = Math.min(60, +d?.parameters?.retry_after || 5) * 1000;
    if (again && i < 4) { console.log(`Telegram did not answer, try ${i}`); await new Promise((ok) => setTimeout(ok, wait)); continue; }
    if (!d) throw new Error('Telegram could not be reached');
    throw new Error(`Telegram refused the message: ${String(d.description || r.status).replaceAll(TOKEN, '***')}`);
  }
}

const { channel } = await read('config.json');
if (!TOKEN || !channel) { console.log(`Not set up yet: ${TOKEN ? '' : 'the TELEGRAM_BOT_TOKEN secret is missing. '}${channel ? '' : 'no channel in alerts/config.json.'}`); process.exit(0); }
const chat = '@' + channel.replace(/^@/, ''), now = Date.now();
let state = await read('state.json').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });     // a damaged file must not repost everything
const save = async () => { state.saved = new Date().toISOString(); await fs.writeFile(here('state.json'), JSON.stringify(state, null, 1) + '\n'); };
if (!state) {
  await post(chat, 'Alerts are on. This channel posts when something big changes on the Cuba, Middle East or Taiwan tracker, such as an FAA flight ban, a confirmed strike, a change in status or a new US travel advisory level.\n\nPosts can arrive minutes to hours after the news. Don’t rely on them for your safety.\n\nhttps://monitoringsituations.xyz');
  state = {}; await save(); console.log('Welcome message posted');
}

const SITES = {
  cuba: [async () => { const g = (f) => get(`cuba-flight-tracker/main/public/${f}`), [summary, notams, notices, strikes, alerts, events] = await Promise.all(['data/summary.json', 'data/notams.json', 'notices.json', 'strikes.json', 'alerts.json', 'events.json'].map(g)); return cubaFacts({ summary, notams, notices, strikes, alerts, events, travel: await maybe('cuba-flight-tracker/main/public/data/travel.json') }, now); }, cubaChanges, cubaStart],
  mideast: [async () => mideastFacts({ situation: await get('mideast-tracker/main/situation.json'), events: await get('mideast-tracker/main/events.json'), travel: await maybe('mideast-tracker/main/data/travel.json') }, now), mideastChanges, mideastStart],
  taiwan: [async () => taiwanFacts({ situation: await get('taiwan-tracker/main/situation.json'), travel: await maybe('taiwan-tracker/main/data/travel.json') }, now), taiwanChanges, taiwanStart],
};
let sent = 0;
// Early reports come first. They must never stop the checked alerts below.
try {
  const feeds = process.env.NO_WATCH ? [] : await readFeeds(), up = feeds.filter((f) => f.state === 'ok').length;
  if (feeds.length) {
    console.log(`News feeds: ${feeds.map((f) => `${f.name} ${f.state}`).join(', ')}`);
    const { out, next } = watchChanges(state.watch, feeds, now), states = feeds.map((f) => `${f.name}: ${f.state}`);
    for (const c of out) if (c.text && sent < MAX) { await post(chat, c.text); sent++; state.watch = { ...c.next, feeds: states }; await save(); console.log(`watch: posted: ${c.text.split('\n')[0]}`); }
    // Saved only when something moved, so that quiet runs add no commits. A topic that stays in the news is refreshed every 3 hours.
    const moved = Object.entries(next.seen).some(([k, t]) => Date.parse(t) - Date.parse(state.watch?.seen?.[k] || 0) > 3 * 3600e3);
    if (out.length || moved || !state.watch || String(state.watch.feeds) !== String(states)) { state.watch = { ...next, feeds: states }; await save(); }
    if (up < 3) { console.log('Too few news feeds could be read'); process.exitCode = 1; }
  }
} catch (e) { console.log(`watch: ${e.message}`); process.exitCode = 1; }
for (const [name, [load, diff, start]] of Object.entries(SITES)) {
  try {
    const f = await load();
    if (!state[name]) { state[name] = start(f); await save(); console.log(`${name}: starting point saved`); continue; }
    for (const c of diff(state[name], f)) {
      if (c.text) { if (sent >= MAX) { console.log('Stopped: too many alerts in one run'); process.exitCode = 1; break; } await post(chat, c.text); sent++; console.log(`${name}: posted: ${c.text.split('\n')[0]}`); }
      state[name] = c.next; await save();
    }
  } catch (e) { console.log(`${name}: ${e.message}`); process.exitCode = 1; }
}
if (now - Date.parse(state.saved) > 14 * 864e5) await save();   // GitHub switches off timers in repos with no activity for 60 days
console.log(`Checked. ${sent} posted.`);

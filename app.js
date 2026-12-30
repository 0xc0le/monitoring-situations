import cuba from './cuba.js';
import taiwan from './taiwan.js';
import mideast from './mideast.js';

// To add a situation, write a file like cuba.js and add it to this list.
const SITUATIONS = [cuba, mideast, taiwan];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PATH = { ok: 'M7 12.5l3.4 3.4L17 9', down: 'M12 7v10M7.5 12.5L12 17l4.5-4.5', stop: 'M8 8l8 8M16 8l-8 8', alert: 'M12 6.5v6.5M12 17.2v.01', q: 'M7 12h10' };
const icon = (kind, c) => `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(${c})"/><path d="${PATH[kind]}" fill="none" stroke="${/warning|serious/.test(c) ? '#0b0b0b' : '#fff'}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

document.getElementById('theme').onclick = () => {
  const el = document.documentElement, dark = el.dataset.theme ? el.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
  el.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('theme', el.dataset.theme); } catch {}
};

async function get(u) {
  const r = await fetch(u, { cache: 'no-cache', signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

for (const p of SITUATIONS) {
  const el = document.createElement('article');
  el.className = 'card';
  document.getElementById('cards').append(el);
  let data = null, site = p.link || p.sites.at(-1), tried = false, shown = '';

  const draw = () => {
    let v = null;
    try { v = data && p.view(data, Date.now()); } catch (e) { console.error(e); }
    // Never let missing data look like good news.
    v ||= tried ? { label: 'Status unavailable', color: '--ink2', icon: 'q', why: 'The latest data didn’t load. Open the tracker, or try again in a few minutes.' } : null;
    const html = `<h2>${esc(p.name)}</h2><p class="about">${esc(p.about)}</p>` + (v ? `
      <p class="lvl">${icon(v.icon, v.color)}<span>${esc(v.label)}</span></p>
      <p class="why">${v.what ? `<b>${esc(v.what)}.</b> ` : ''}${esc(v.why)}</p>
      ${v.latest ? `<p class="latest"><span>Latest event · ${esc(v.latest.when)}</span><b>${esc(v.latest.label)}</b><span>${esc(v.latest.basis)}</span></p>` : ''}` : '<p class="why">Loading status…</p>') +
      `<div class="foot"><a class="open" href="${esc(site)}">Open ${esc(p.name)}</a>${v?.asOf ? `<p class="meta">${esc(v.asOf)}</p>` : ''}</div>`;
    if (html === shown) return;
    el.innerHTML = shown = html;
    el.style.setProperty('--s', `var(${v?.color || '--axis'})`);
  };

  const load = async () => {
    for (const base of p.sites) {
      try {
        const need = await Promise.all(p.files.map((f) => get(base + f)));
        const extra = await Promise.all(p.optional.map((f) => get(base + f).catch(() => null)));
        data = [...need, ...extra]; site = p.link || base; break;
      } catch { /* try the next address */ }
    }
    tried = true; draw();
  };
  draw(); load();
  setInterval(load, 10 * 60e3);
  setInterval(draw, 30e3); // a ban can start or end between loads
}

// Early warning: reads public news feeds every run and posts when at least two outlets headline the same major event.
// It matches words, so it is quick but not checked by anyone. Posts say so, and never copy the headlines.
const H = 3600e3, FRESH = 3 * H, QUIET = 12 * H;
export const FEEDS = [
  ['Al Jazeera', 'https://www.aljazeera.com/xml/rss/all.xml'], ['Fox News', 'https://moxie.foxnews.com/google-publisher/world.xml'], ['NPR', 'https://feeds.npr.org/1001/rss.xml'],
  ['CBS News', 'https://www.cbsnews.com/latest/rss/main'], ['CBS News', 'https://www.cbsnews.com/latest/rss/world'], ['Sky News', 'https://feeds.skynews.com/feeds/rss/world.xml'],
  ['ABC News', 'https://abcnews.com/abcnews/internationalheadlines'], ['PBS News', 'https://www.pbs.org/newshour/feeds/rss/headlines'],
];
const WHO = '(?:US|United States|America|American|Israel|Israeli|Trump|IDF|Pentagon)', DID = '(?:launch\\w*|begins?|began|starts?|started|resum\\w+|carr(?:y|ies|ied) out|conduct(?:s|ed)?|confirm(?:s|ed)?|announce[sd]?|unleash\\w*|order(?:s|ed)|under ?way|hits?)';
const BLOW = '(?:strikes?|airstrikes?|attacks?|bombs?|bombing|missiles?|raids?|assault)', HIT = '(?:strikes?|struck|bombs?|bombed|attacks?|attacked|hits?|pounds?|invades?|invaded)(?! (?:on|against|in|at|to|by)\\b)';
const struck = (place) => [new RegExp(`\\b${WHO}\\b.*\\b${DID}\\b.*\\b${BLOW}\\b.*\\b(?:${place})`), new RegExp(`\\b${WHO}\\b.*\\b${BLOW} (?:on|against|in) (?:\\w+ )?(?:${place}).*\\b${DID}\\b`), new RegExp(`\\b${WHO}\\b (?:\\w+ ){0,2}${HIT} (?:\\w+ ){0,2}(?:${place})`)];
const IRAN = "Iran(?![-\\w])|Tehran|Iranian (?:cit|nuclear|military|soil|capital|target|site)", FIRE = '(?:fires?|fired|launch(?:es|ed)?|strikes?|struck|attacks?|attacked|hits?|retaliates?|retaliated)';
export const TOPICS = [
  { id: 'iran-struck', flag: '🌍 MIDDLE EAST', say: 'US or Israeli strikes on Iran', site: 'https://middleeast.monitoringsituations.xyz', re: [...struck(IRAN), /\b(?:explosions?|blasts?)\b.*\b(?:Tehran|Isfahan|across Iran|in Iran)\b/i] },
  { id: 'iran-israel', flag: '🌍 MIDDLE EAST', say: 'an Iranian attack on Israel', site: 'https://middleeast.monitoringsituations.xyz', re: [new RegExp(`\\bIran(?:ian missiles)?\\b (?:\\w+ ){0,2}${FIRE}\\b.*\\b(?:Israel|Tel Aviv|Jerusalem)`)] },
  { id: 'iran-gulf', flag: '🌍 MIDDLE EAST', say: 'an Iranian attack on a Gulf state or a US base', site: 'https://middleeast.monitoringsituations.xyz', re: [new RegExp(`\\bIran(?:ian (?:missiles|drones))?\\b (?:\\w+ ){0,2}${FIRE}\\b.*\\b(?:Kuwait|Qatar|Bahrain|UAE|Emirates|Dubai|Saudi|Gulf states?|US bases?|US troops|American (?:bases?|troops))`)] },
  { id: 'iran-truce', flag: '🌍 MIDDLE EAST', say: 'a ceasefire involving Iran', site: 'https://middleeast.monitoringsituations.xyz', re: [/\bIran\b.*\b(?:agree[sd]?|announce[sd]?|declare[sd]?|accepts?|reach(?:es|ed)?|takes? effect|begins?)\b.*\b(?:ceasefire|truce)\b/i, /\b(?:agree[sd]?|announce[sd]?|declare[sd]?|accepts?|reach(?:es|ed)?)\b.*\b(?:ceasefire|truce)\b.*\bIran\b/i, /\b(?:ceasefire|truce)\b.*\bIran\b.*\b(?:takes? effect|begins?|announced|agreed|reached)\b/i] },
  { id: 'iran-leader', flag: '🌍 MIDDLE EAST', say: 'the death of Iran’s supreme leader', site: 'https://middleeast.monitoringsituations.xyz', re: [/\b(?:Khamenei|supreme leader)\b (?:is |was |has been |reported )?(?:killed|dead|dies|assassinated)\b/i] },
  { id: 'cuba-struck', flag: '🇨🇺 CUBA', say: 'US strikes on Cuba or US forces entering it', site: 'https://cuba.monitoringsituations.xyz', re: [...struck('Cuba\\b|Havana'), /\b(?:US|American) (?:troops|forces|marines)\b.*\b(?:land|enter|invade)\w*\b.*\bCuba\b/i] },
  { id: 'cuba-attacks', flag: '🇨🇺 CUBA', say: 'a Cuban attack on US forces or territory', site: 'https://cuba.monitoringsituations.xyz', re: [new RegExp(`\\bCuba(?:n (?:forces|drones|missiles))?\\b (?:\\w+ ){0,2}(?:${FIRE}|shoots? down|shot down)\\b.*\\b(?:US|American|Guantanamo|Florida|Miami)\\b`)] },
  { id: 'taiwan', flag: '🇹🇼 TAIWAN', say: 'a major Chinese operation against Taiwan', site: 'https://taiwan.monitoringsituations.xyz', re: [/\b(?:China|Chinese|Beijing|PLA)\b.*\b(?:launch\w*|begins?|began|starts?|announce[sd]?|declare[sd]?|impose[sd]?)\b.*\b(?:drills?|exercises?|blockade|quarantine|attack|invasion|strikes?|missiles?)\b.*\bTaiwan\b/i, /\b(?:China|Chinese (?:forces|troops|military))\b (?:\w+ )?(?:attacks?|invades?|invaded|blockades?|bombs?|strikes?|encircles?|surrounds?)\b (?:\w+ )?Taiwan\b/i, /\b(?:China|Chinese)\b.*\b(?:seizes?|seized)\b.*\b(?:Kinmen|Matsu|Pratas)\b/i] },
];
// Talk about a possible, past or denied event is not a report that it is happening.
const TALK = /\?|\b(?:weigh\w*|could|may|might|would|will|should|threat\w*|warn\w*|vow\w*|plans?|planned|planning|prepar\w+|ready|consider\w*|mulls?|if|fears?|risks?|den(?:y|ies|ied)|no|not|never|rule[sd]? out|how|why|what|who|where|when|anniversary|criti\w+|condemn\w*|footage|photos?|podcast|analysis|opinion|explain\w*|history|simulat\w+|depict\w*|calls? for|urges?|expected|possible|potential|likely|imminent|averted|foiled|20\d\d|last (?:week|month|year)|investigat\w+|probe|lawmakers?|poll|vote)\b/i;
const plain = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').replace(/[‘’]/g, "'").replace(/\bU\.\s?S\.?(?=\W|$)/g, 'US').replace(/\bU\.A\.E\.?/g, 'UAE').replace(/\s+/g, ' ').trim();
export function topicsOf(title) {
  // The news comes first in a headline: what follows "after" or "since" is usually background.
  const t = plain(title).replace(/^(?:breaking|live(?: updates?)?|watch|update)\s*[:|-]\s*/i, '').split(/,? (?:(?:days?|weeks?|hours?) )?(?:after|since|before|amid|following)\b/i)[0];
  return TALK.test(t) ? [] : TOPICS.filter((k) => k.re.some((r) => r.test(t))).map((k) => k.id);
}
export const itemsOf = (xml) => [...String(xml).matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)].map(([, x]) => { const g = (n) => new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)</${n}>`).exec(x)?.[1] || ''; return { title: plain(g('title')), url: plain(g('link')), at: Date.parse(plain(g('pubDate'))) }; }).filter((i) => i.title && i.at);

// seen: when each topic was last in the news. It posts again only after 12 quiet hours, so a long war is not a stream of repeats.
export function watchChanges(was, feeds, now) {
  const out = [], first = !was; let s = { ...was, seen: { ...was?.seen } };
  for (const k of TOPICS) {
    const by = new Map();
    for (const { name, items } of feeds) for (const i of items) if (now - i.at < FRESH && i.at < now + H / 4 && /^https:\/\//.test(i.url) && !by.has(name) && topicsOf(i.title).includes(k.id)) by.set(name, i.url);
    if (by.size < (first ? 1 : 2)) continue;
    const quiet = now - Date.parse(s.seen[k.id] || 0) > QUIET;
    s = { ...s, seen: { ...s.seen, [k.id]: new Date(now).toISOString() } };
    const names = [...by.keys()];
    if (quiet) out.push({ text: first ? null : `🚨 EARLY REPORT, ${k.flag}: News outlets are reporting ${k.say}.\n\nReported by ${names.slice(0, -1).join(', ')} and ${names.at(-1)}. This came from an automatic scan of headlines and has not been checked yet. The tracker will follow.\n\n${[...by.values()].slice(0, 3).join('\n')}\n\n${k.site}`, next: s });
  }
  return { out, next: s };
}
export async function readFeeds(get = fetch) {
  return Promise.all(FEEDS.map(async ([name, url]) => {
    try { const r = await get(url, { headers: { 'user-agent': 'monitoringsituations.xyz alerts (+https://monitoringsituations.xyz)' }, signal: AbortSignal.timeout(20000) }); if (!r.ok) return { name, url, items: [], state: `HTTP ${r.status}` }; const items = itemsOf(await r.text()); return { name, url, items, state: items.length ? 'ok' : 'empty' }; }
    catch { return { name, url, items: [], state: 'unreachable' }; }
  }));
}

// Kpax backend: AI search and live "Find a lead" inventory. Keeps your Claude API key off the browser.
//
// Run:  node server/ai-search.mjs
//
// Find a lead has two engines (LEADS_ENGINE=api|cli; default: api when ANTHROPIC_API_KEY is set, else cli):
//   api – the Claude API with web search (needs ANTHROPIC_API_KEY, or `ant auth login`). Use this for a real site.
//   cli – runs Claude Code on this computer (`claude -p`) under your own Claude Code login, no API key.
//         For trying it out on your own machine only, not for a site other people use.
// Then set in the app:
//   src/app/core/ai.service.ts    AI_ENDPOINT    = 'http://localhost:8787/api/ai-search'
//   src/app/core/lead.service.ts  LEADS_ENDPOINT = 'http://localhost:8787/api/find-leads'
//
// /api/ai-search   { prompt }  → the JSON object Claude writes (filters for the search page)
// /api/find-leads  { code }    → { code, place, listings[], searchedAt }: live listings near a postal/ZIP
//                                code, found with Claude's web search. Every link is checked against
//                                the pages the search actually returned; listings with a made-up link are dropped.
//                  { code, stream: true } → the same, as NDJSON lines while Claude works:
//                                {type:'step', kind:'start'|'search'|'read'|'found'|'write'|'check'|'cache', text, sites?}
//                                … then {type:'done', data} or {type:'error', error}.
//
// OpenAI: put OPENAI_API_KEY=sk-... in the .env file in the project folder (next to package.json).
//   Both endpoints then use OpenAI (Responses API + web search). Models: OPENAI_MODEL, OPENAI_SEARCH_MODEL.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import { sendCode, verifyCode } from './auth.mjs';

// Load .env from the project folder (Node 20.12+), whatever folder the server is started from.
const ENV_FILE = new URL('../.env', import.meta.url);
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const PORT = Number(process.env.PORT) || 8787;
const SEARCH_MODEL = 'claude-haiku-5-5';   // fast filter parsing for the search page
const LEADS_MODEL = 'claude-opus-5-5';     // web research for Find a lead
const OPENAI_SEARCH_MODEL = process.env.OPENAI_SEARCH_MODEL || 'gpt-5.4-mini';
const OPENAI_LEADS_MODEL = process.env.OPENAI_MODEL || 'gpt-5.5';
const MAX_LISTINGS = 30;
const PER_SITE = 8;                        // at most this many listings from any one website
const CACHE_MINUTES = 30;                  // same code within this time reuses the last answer (saves cost)

const LEADS_ENGINE = process.env.LEADS_ENGINE || (process.env.OPENAI_API_KEY ? 'openai' : process.env.ANTHROPIC_API_KEY ? 'api' : 'cli');
let apiClient = null;
const client = () => (apiClient ??= new Anthropic());
const cache = new Map();                   // code → { at, data }

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.end();
  const auth = { '/api/auth/send-code': sendCode, '/api/auth/verify-code': verifyCode }[req.url];
  if (req.method !== 'POST' || !(auth || ['/api/ai-search', '/api/find-leads'].includes(req.url))) { res.statusCode = 404; return res.end(); }
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 20000) { res.statusCode = 413; return res.end(); } }
  let input;
  try { input = JSON.parse(body || '{}'); } catch { input = {}; }
  if (req.url === '/api/find-leads' && input.stream === true) return streamLeads(input, res);
  res.setHeader('Content-Type', 'application/json');
  if (auth) {
    const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',')[0].trim();
    try { res.end(JSON.stringify(await auth(input ?? {}, ip))); }
    catch (e) {
      if (!e.expose) console.error(req.url, e);
      res.statusCode = e.expose ? e.status : 500;
      res.end(JSON.stringify({ error: e.expose ? e.message : 'Sign-in failed. Please try again.' }));
    }
    return;
  }
  try {
    const out = req.url === '/api/ai-search' ? await aiSearch(input) : await findLeads(input);
    res.end(JSON.stringify(out));
  } catch (e) {
    console.error(req.url, e);
    res.statusCode = e.status === 400 ? 400 : 500;
    res.end(JSON.stringify({ error: e.status === 400 ? e.message : 'The AI request failed. Check the server log.' }));
  }
}).listen(PORT, () => console.log(`Kpax backend on http://localhost:${PORT}  (/api/ai-search, /api/find-leads; Find a lead engine: ${LEADS_ENGINE})`));

/* ---------- search page: plain English → filters ---------- */
async function aiSearch({ prompt }) {
  if (LEADS_ENGINE === 'openai') {
    const r = await openai({ model: OPENAI_SEARCH_MODEL, input: String(prompt ?? '').slice(0, 6000), text: { format: { type: 'json_object' } } });
    return lastJson([{ type: 'text', text: outputText(r) }]) ?? {};
  }
  const msg = await client().messages.create({
    model: SEARCH_MODEL, max_tokens: 2000,
    messages: [{ role: 'user', content: String(prompt ?? '').slice(0, 6000) }],
  });
  return lastJson(msg.content) ?? {};
}

/* ---------- Find a lead: live inventory near a code ---------- */
/** Streams progress lines while the search runs, so the page can show where the details come from. */
async function streamLeads(input, res) {
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');
  let open = true;
  res.on('close', () => (open = false));
  const send = o => { if (open) res.write(JSON.stringify(o) + '\n'); };
  try {
    const data = await findLeads(input, s => send({ type: 'step', ...s }));
    send({ type: 'done', data });
  } catch (e) {
    console.error('/api/find-leads', e);
    send({ type: 'error', error: e.status === 400 ? e.message : 'The live search failed. Check the server log and try again.' });
  }
  res.end();
}

async function findLeads({ code: raw }, step = () => {}) {
  const code = normaliseCode(String(raw ?? ''));
  if (!code) throw Object.assign(new Error('Enter a Canadian postal code (R3N 0A1) or a US ZIP code (55401).'), { status: 400 });
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < CACHE_MINUTES * 60_000) {
    step({ kind: 'cache', text: `Claude searched ${code} a few minutes ago. Showing those results.` });
    return hit.data;
  }
  step({ kind: 'start', text: `Asking ${LEADS_ENGINE === 'openai' ? 'OpenAI' : 'Claude'} to find homes listed near ${code}` });
  const data = LEADS_ENGINE === 'openai' ? await findLeadsOpenAI(code, step)
    : LEADS_ENGINE === 'cli' ? await findLeadsCli(code, step) : await findLeadsApi(code, step);
  cache.set(code, { at: Date.now(), data });
  return data;
}

async function findLeadsApi(code, step) {
  const tools = [
    { type: 'web_search_20260318', name: 'web_search', max_uses: 8 },
    { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 6 },
  ];
  const messages = [{ role: 'user', content: leadsPrompt(code) }];
  const seen = new Set();                  // every URL the web tools returned
  let msg, container;
  for (let turn = 0; turn < 6; turn++) {   // web tools can pause a long turn: resume it, capped
    const stream = client().beta.messages.stream({
      model: LEADS_MODEL, max_tokens: 64000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium' },
      tools, messages, ...(container ? { container } : {}),
    });
    stream.on('contentBlock', b => reportBlock(b, step));
    msg = await stream.finalMessage();
    if (msg.container?.id) container = msg.container.id;
    collectUrls(msg.content, seen);
    if (msg.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: msg.content });
  }
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined this search.');
  if (msg.stop_reason === 'pause_turn') throw new Error('The web search did not finish. Try again.');

  const out = lastJson(msg.content) ?? {};
  step({ kind: 'write', text: `Claude is writing up ${Array.isArray(out.listings) ? out.listings.length + ' ' : ''}listings` });
  const listings = (Array.isArray(out.listings) ? out.listings : [])
    .map(cleanListing).filter(l => l && seen.has(urlKey(l.url)))
    .slice(0, MAX_LISTINGS);
  return result(code, out, listings);
}

/* ---------- OpenAI (Responses API with web search) ---------- */
async function openai(body) {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6 * 60_000),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${data?.error?.message ?? 'request failed'}`);
  return data;
}
const outputText = r => (r?.output ?? []).filter(o => o.type === 'message')
  .flatMap(o => o.content ?? []).filter(c => c.type === 'output_text').map(c => c.text).join('\n');

/**
 * Find a lead with OpenAI's web search. A link is kept if the search returned it (sources or citations);
 * any other link must open (not 404/410/unreachable).
 */
async function findLeadsOpenAI(code, step) {
  step({ kind: 'search', text: `OpenAI is searching the web for homes near ${code}` });
  const r = await openai({
    model: OPENAI_LEADS_MODEL,
    input: leadsPrompt(code),
    tools: [{ type: 'web_search' }],
    include: ['web_search_call.action.sources'],
  });
  const seen = new Set();
  for (const o of r.output ?? []) {
    if (o.type === 'web_search_call') {
      const a = o.action ?? {};
      if (a.query) step({ kind: 'search', text: `Searched the web for “${str(a.query, 140)}”` });
      if (a.url) seen.add(urlKey(a.url));
      const urls = (a.sources ?? []).map(s => s?.url).filter(Boolean);
      urls.forEach(u => seen.add(urlKey(u)));
      const sites = [...new Set(urls.map(siteName).filter(Boolean))].slice(0, 8);
      if (sites.length) step({ kind: 'found', text: `Found results on ${listJoin(sites.slice(0, 4))}${sites.length > 4 ? ` and ${sites.length - 4} more` : ''}`, sites });
    }
    if (o.type === 'message') for (const c of o.content ?? []) for (const n of c.annotations ?? []) if (n.url) seen.add(urlKey(n.url));
  }
  const out = lastJson([{ type: 'text', text: outputText(r) }]);
  if (!out) throw new Error('OpenAI did not return listings: ' + outputText(r).slice(0, 200));
  const rows = (Array.isArray(out.listings) ? out.listings : []).map(cleanListing).filter(Boolean).slice(0, MAX_LISTINGS);
  step({ kind: 'check', text: `Checking that the ${rows.length} listing links open` });
  const ok = await Promise.all(rows.map(l => seen.has(urlKey(l.url)) || linkWorks(l.url)));
  return result(code, out, rows.filter((_, i) => ok[i]));
}

/**
 * Same search through Claude Code's print mode. Claude Code only gets its web tools (no files, no shell).
 * It doesn't hand back the raw search results, so each link is checked instead: a link that
 * returns 404/410 or doesn't resolve is dropped. (Sites that block bots, like Zillow, answer 403: kept.)
 */
async function findLeadsCli(code, step) {
  const final = await runClaudeCode(leadsPrompt(code), step);
  if (!final) throw new Error('Claude Code ended without an answer.');
  if (final.is_error) throw new Error('Claude Code: ' + String(final.result ?? final.subtype).slice(0, 200));
  const out = lastJson([{ type: 'text', text: String(final.result ?? '') }]);
  if (!out) throw new Error('Claude Code did not return listings: ' + String(final.result ?? '').slice(0, 200));
  const rows = (Array.isArray(out?.listings) ? out.listings : []).map(cleanListing).filter(Boolean).slice(0, MAX_LISTINGS);
  step({ kind: 'check', text: `Checking that the ${rows.length} listing links open` });
  const ok = await Promise.all(rows.map(l => linkWorks(l.url)));
  return result(code, out, rows.filter((_, i) => ok[i]));
}

/** Runs `claude -p` with stream-json output; reports each web search/fetch through step(); resolves with the final result event. */
function runClaudeCode(prompt, step) {
  return new Promise((resolve, reject) => {
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--allowedTools', 'WebSearch,WebFetch', '--disallowedTools', 'Bash,Edit,Write,NotebookEdit'];
    // CLAUDE_BIN: full path to a claude executable (e.g. the one bundled with the VS Code extension). Default: `claude` on PATH.
    const bin = process.env.CLAUDE_BIN;
    const p = bin ? spawn(bin, args, { windowsHide: true }) : spawn('claude', args, { shell: process.platform === 'win32', windowsHide: true });
    let buf = '', err = '', final = null;
    const timer = setTimeout(() => { p.kill(); reject(new Error('Claude Code took longer than 6 minutes.')); }, 6 * 60_000);
    const line = l => {
      let ev; try { ev = JSON.parse(l); } catch { return; }
      if (ev.type === 'result') { final = ev; step({ kind: 'write', text: 'Claude is writing up the listings' }); return; }
      for (const b of ev.message?.content ?? []) reportBlock(b, step);
    };
    p.stdout.on('data', d => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
    });
    p.stderr.on('data', d => (err += d));
    p.on('error', e => { clearTimeout(timer); reject(new Error('Could not start Claude Code (`claude`). Is it installed? ' + e.message)); });
    p.on('close', c => {
      clearTimeout(timer);
      if (buf.trim()) line(buf);
      c === 0 || final ? resolve(final) : reject(new Error(`Claude Code exited with ${c}: ${err.slice(0, 300)}`));
    });
    p.stdin.end(prompt);
  });
}

/**
 * Turns one content block (Claude Code's tool_use/tool_result, or the API's server_tool_use/web_*_tool_result)
 * into a progress step: what Claude searched, which page it is reading, which sites the results came from.
 */
function reportBlock(b, step) {
  if (!b || typeof b !== 'object') return;
  if (b.type === 'tool_use' || b.type === 'server_tool_use') {
    const name = String(b.name).toLowerCase().replace('_', ''), inp = b.input ?? {};   // WebSearch / web_search …
    if (name === 'websearch' && inp.query) step({ kind: 'search', text: `Searching the web for “${str(inp.query, 140)}”` });
    else if (name === 'webfetch' && inp.url) step({ kind: 'read', text: `Reading ${siteName(inp.url)}`, sites: [siteName(inp.url)], url: str(inp.url, 300) });
    return;
  }
  if (b.type === 'tool_result' || /_tool_result$/.test(b.type)) {
    const urls = new Set();
    JSON.stringify(b.content ?? '').replace(/https?:\/\/[^\s"'<>)\]\\]+/g, u => { urls.add(u); return u; });
    const sites = [...new Set([...urls].map(siteName).filter(Boolean))].slice(0, 8);
    if (sites.length) step({ kind: 'found', text: `Found results on ${listJoin(sites.slice(0, 4))}${sites.length > 4 ? ` and ${sites.length - 4} more` : ''}`, sites });
  }
}
const SITE_NAMES = {
  'zillow.com': 'Zillow', 'realtor.com': 'Realtor.com', 'redfin.com': 'Redfin', 'trulia.com': 'Trulia',
  'apartments.com': 'Apartments.com', 'homes.com': 'Homes.com', 'realtor.ca': 'Realtor.ca', 'zolo.ca': 'Zolo',
  'rentals.ca': 'Rentals.ca', 'zumper.com': 'Zumper', 'rent.com': 'Rent.com', 'hotpads.com': 'HotPads',
  'movoto.com': 'Movoto', 'compass.com': 'Compass', 'coldwellbanker.com': 'Coldwell Banker',
  'remax.com': 'RE/MAX', 'remax.ca': 'RE/MAX', 'century21.com': 'Century 21', 'kw.com': 'Keller Williams',
  'edinarealty.com': 'Edina Realty', 'point2homes.com': 'Point2', 'condos.ca': 'Condos.ca', 'kijiji.ca': 'Kijiji',
  'craigslist.org': 'Craigslist', 'rentcafe.com': 'RentCafe', 'apartmentlist.com': 'Apartment List',
};
function siteName(u) {
  let h; try { h = new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
  const base = h.split('.').slice(-2).join('.');
  return SITE_NAMES[h] || SITE_NAMES[base] || h;
}
const listJoin = a => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0] ?? '');

async function linkWorks(url) {
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (link check)' } });
    r.body?.cancel();
    return r.status !== 404 && r.status !== 410;
  } catch (e) { return e?.name === 'TimeoutError'; }  // DNS failure etc. → drop; slow site → keep
}

/** Takes at most PER_SITE listings from each website and alternates between sites, so one site can't fill the page. */
function mixSites(listings) {
  const bySite = new Map();
  for (const l of listings) {
    const k = siteName(l.url) || l.source;
    if (!bySite.has(k)) bySite.set(k, []);
    if (bySite.get(k).length < PER_SITE) bySite.get(k).push(l);
  }
  const lists = [...bySite.values()], out = [];
  for (let i = 0; out.length < MAX_LISTINGS && lists.some(a => i < a.length); i++)
    for (const a of lists) if (i < a.length && out.length < MAX_LISTINGS) out.push(a[i]);
  return out;
}

function result(code, out, listings) {
  listings = mixSites(listings);
  return {
    code, place: str(out?.place, 80) || code, listings,
    searchedAt: new Date().toISOString(),
    note: listings.length ? '' : 'No live listings with a working link were found for this code.',
  };
}

function leadsPrompt(code) {
  return `Find homes that are listed right now for sale or for rent in, or close to, the postal/ZIP code "${code}".

Use web search, and run a separate search for each kind of source instead of relying on one site:
- US codes: Realtor.com, Redfin, Homes.com, Trulia, Zillow, Movoto, Apartments.com, Zumper, Rent.com, HotPads
- Canadian codes: Realtor.ca, Zolo, Point2 Homes, Condos.ca, Rentals.ca, Zumper, Kijiji
- Always also: local brokerage and MLS sites for the area (RE/MAX, Coldwell Banker, Century 21, Keller Williams, the local board of Realtors' site), and local property managers for rentals.
Fetch a results page when the search snippet does not show the details.
Find as many separate listings as you can, up to ${MAX_LISTINGS}. Use at least 4 different websites, and take no more than ${PER_SITE} listings from any one website. Include both homes for sale and homes for rent when there are some. Skip homes that are sold, pending or off the market, and list each home only once.

Rules:
- "url" must be the address of a page that your search or fetch actually returned, copied exactly. Prefer the home's own listing page; otherwise the results page that shows it. Never build or guess a URL.
- Use only facts shown on those pages. If a number is not shown, use null. Do not invent prices, sizes or features.
- "description": 2 or 3 short sentences in plain English for a home buyer: what kind of home it is, its size and layout (beds, baths, square feet), and its standout features as the listing describes them.

When you are done, reply with only this JSON, no other text:
{"place": "the area this code covers, e.g. 'Minneapolis, MN 55401'",
 "listings": [{"address": "street address", "city": "city, province/state and code", "status": "sale" or "rent",
   "price": number (CAD or USD as listed; monthly rent for rentals) or null, "currency": "CAD" or "USD",
   "beds": number or null, "baths": number or null, "sqft": number or null, "lotSqft": number or null, "yearBuilt": number or null,
   "type": "House" | "Townhouse" | "Condo" | "Apartment" | "Multi-family" | "Lot/Land" | "Manufactured" | "Other",
   "description": "...", "url": "...", "source": "site name, e.g. Zillow"}]}`;
}

/* ---------- helpers ---------- */
function normaliseCode(raw) {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  const ca = t.match(/^([A-Z]\d[A-Z])(\d[A-Z]\d)?$/);
  if (ca) return ca[2] ? `${ca[1]} ${ca[2]}` : ca[1];
  const us = t.match(/^(\d{5})(?:-?\d{4})?$/);
  return us ? us[1] : null;
}

/** Walks every web tool result block and records the URLs in it. */
function collectUrls(content, seen) {
  const walk = v => {
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v.url === 'string') seen.add(urlKey(v.url));
    for (const k of Object.keys(v)) if (k !== 'encrypted_content') walk(v[k]);
  };
  for (const b of content) if (/_tool_result$/.test(b.type)) walk(b);
}
function urlKey(u) {
  try { const x = new URL(u); return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); }
  catch { return ''; }
}

const TYPES = ['House', 'Townhouse', 'Condo', 'Apartment', 'Multi-family', 'Lot/Land', 'Manufactured', 'Other'];
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const num = v => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : null);
function cleanListing(l) {
  if (!l || typeof l !== 'object') return null;
  const url = str(l.url, 600);
  if (!/^https:\/\//i.test(url) || !str(l.address, 160)) return null;
  return {
    address: str(l.address, 160), city: str(l.city, 120),
    status: l.status === 'rent' ? 'rent' : 'sale',
    price: num(l.price), currency: l.currency === 'USD' ? 'USD' : 'CAD',
    beds: num(l.beds), baths: num(l.baths), sqft: num(l.sqft), lotSqft: num(l.lotSqft), yearBuilt: num(l.yearBuilt),
    type: TYPES.includes(l.type) ? l.type : 'Other',
    description: str(l.description, 700), url, source: str(l.source, 40) || new URL(url).hostname.replace(/^www\./, ''),
  };
}

/** The JSON object in the last text block of a reply. */
function lastJson(content) {
  const text = content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(text.slice(a, b + 1)); } catch { return null; }
}

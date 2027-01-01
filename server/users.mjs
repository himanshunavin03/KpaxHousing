// Remembers which emails have already proved themselves with a code.
//
// Two places, so it works both on your computer and on Render:
//   server/data/users.json  a small local file (Render's free plan wipes it on every restart)
//   Brevo contact list      "Kpax verified", which survives restarts. Used when BREVO_API_KEY is set.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST = 'Kpax verified';
const file = () => process.env.USERS_FILE || fileURLToPath(new URL('./data/users.json', import.meta.url));
let known, listId;

function local() {
  if (!known) {
    try { known = new Set(JSON.parse(readFileSync(file(), 'utf8'))); } catch { known = new Set(); }
  }
  return known;
}

async function brevo(path, body) {
  const res = await fetch('https://api.brevo.com/v3' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15_000),
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Brevo ${res.status} ${await res.text().catch(() => '')}`);
  return res.status === 204 ? {} : res.json();
}

/** The id of the "Kpax verified" list, creating it the first time. */
async function verifiedList() {
  if (listId) return listId;
  for (let offset = 0; ; offset += 50) {
    const page = await brevo(`/contacts/lists?limit=50&offset=${offset}`);
    const found = page?.lists?.find(l => l.name === LIST);
    if (found) return (listId = found.id);
    if (!page?.lists || page.lists.length < 50) break;
  }
  const folder = (await brevo('/contacts/folders?limit=10&offset=0'))?.folders?.[0]?.id
    ?? (await brevo('/contacts/folders', { name: 'Kpax' })).id;
  return (listId = (await brevo('/contacts/lists', { name: LIST, folderId: folder })).id);
}

export async function isVerified(email) {
  if (local().has(email)) return true;
  if (!process.env.BREVO_API_KEY) return false;
  try {
    const contact = await brevo('/contacts/' + encodeURIComponent(email));
    return !!contact && contact.listIds?.includes(await verifiedList()) === true;
  } catch (e) { console.error(e.message); return false; }   // not sure → ask for a code
}

export async function rememberVerified(email) {
  local().add(email);
  try {
    mkdirSync(dirname(file()), { recursive: true });
    writeFileSync(file(), JSON.stringify([...known], null, 2));
  } catch (e) { console.error('Could not save the user file:', e.message); }
  if (!process.env.BREVO_API_KEY) return;
  try { await brevo('/contacts', { email, listIds: [await verifiedList()], updateEnabled: true }); }
  catch (e) { console.error(e.message); }
}

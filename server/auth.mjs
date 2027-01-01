// Email sign-in: send a 6-digit code, check it, hand back a signed session token.
//
//   POST /api/auth/send-code    { email }        → { ok: true }, or a session if this email was verified before
//   POST /api/auth/verify-code  { email, code }  → { email, token, expiresAt }
//
// Settings (.env locally, Environment on Render):
//   BREVO_API_KEY  Brevo API key. Without it (your own computer only) the code is printed in this terminal.
//   MAIL_FROM      the sender address you verified in Brevo
//   AUTH_SECRET    any long random text; signs the session tokens
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { isVerified, rememberVerified } from './users.mjs';

const CODE_MINUTES = 10;
const MAX_TRIES = 5;
const RESEND_SECONDS = 60;
const PER_IP_PER_HOUR = 10;
const PER_DAY = 200;                       // stays under Brevo's free 300 emails a day
const SESSION_DAYS = 30;

const codes = new Map();                   // email → { hash, expires, tries, sentAt }
const ipSends = new Map();                 // ip → [times]
const ipLogins = new Map();                // ip → [times] of sign-ins without a code
let daySends = [];
let devSecret;

const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const secret = () => {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.RENDER) throw fail(503, 'Sign-in is not set up yet (AUTH_SECRET is missing).');
  return (devSecret ??= randomBytes(32).toString('hex'));
};
const sign = text => createHmac('sha256', secret()).update(text).digest('base64url');

function cleanEmail(v) {
  const email = String(v ?? '').trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) throw fail(400, 'Enter a valid email address.');
  return email;
}

export async function sendCode({ email: raw }, ip) {
  const email = cleanEmail(raw), now = Date.now();
  secret();                                // fail early if the server isn't set up
  if (await isVerified(email)) {           // verified once before: the email is enough
    const logins = (ipLogins.get(ip) ?? []).filter(t => now - t < 3_600_000);
    if (logins.length >= 30) throw fail(429, 'Too many sign-ins. Try again later.');
    ipLogins.set(ip, [...logins, now]);
    return session(email);
  }
  for (const [k, v] of codes) if (v.expires < now) codes.delete(k);

  const last = codes.get(email)?.sentAt ?? 0;
  if (now - last < RESEND_SECONDS * 1000) throw fail(429, 'A code was just sent. Wait a minute before asking again.');
  const recent = (ipSends.get(ip) ?? []).filter(t => now - t < 3_600_000);
  daySends = daySends.filter(t => now - t < 86_400_000);
  if (recent.length >= PER_IP_PER_HOUR || daySends.length >= PER_DAY) throw fail(429, 'Too many codes requested. Try again later.');

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  // Recorded before sending, so two quick requests can't both send.
  codes.set(email, { hash: sign(email + ':' + code), expires: now + CODE_MINUTES * 60_000, tries: 0, sentAt: now });
  ipSends.set(ip, [...recent, now]);
  daySends.push(now);
  try { await mail(email, code); }
  catch (e) { codes.delete(email); throw e; }
  return { ok: true };
}

async function mail(to, code) {
  const key = process.env.BREVO_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) {
    if (process.env.RENDER) throw fail(503, 'Sign-in email is not set up yet (BREVO_API_KEY and MAIL_FROM).');
    console.log(`[sign-in] Brevo not set up. Code for ${to}: ${code}`);
    return;
  }
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'api-key': key },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      sender: { name: 'Kpax', email: from },
      to: [{ email: to }],
      subject: `${code} is your Kpax code`,
      textContent: `Your Kpax sign-in code is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`,
    }),
  });
  if (!res.ok) {
    console.error('Brevo', res.status, await res.text().catch(() => ''));
    throw fail(502, 'The email could not be sent. Please try again.');
  }
}

export async function verifyCode({ email: raw, code }) {
  const email = cleanEmail(raw), entry = codes.get(email);
  if (!entry || entry.expires < Date.now()) throw fail(400, 'That code has expired. Ask for a new one.');
  if (++entry.tries > MAX_TRIES) throw fail(429, 'Too many wrong tries. Ask for a new code.');
  const given = Buffer.from(sign(email + ':' + String(code ?? '').trim())), want = Buffer.from(entry.hash);
  if (given.length !== want.length || !timingSafeEqual(given, want)) throw fail(400, 'That code is not right. Check the email and try again.');
  codes.delete(email);                     // one use only
  await rememberVerified(email);
  return session(email);
}

function session(email) {
  const expiresAt = Date.now() + SESSION_DAYS * 86_400_000;
  const body = Buffer.from(JSON.stringify({ email, expiresAt })).toString('base64url');
  return { email, expiresAt, token: `${body}.${sign(body)}` };
}

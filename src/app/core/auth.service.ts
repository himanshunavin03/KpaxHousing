import { Injectable, signal } from '@angular/core';
import { API_URL } from '../../environments/api';

export interface Session { email: string; token: string; expiresAt: number; }

const KEY = 'kpax.session';
const base = API_URL || (['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8787' : '');

/** Email-code sign-in. The backend (server/auth.mjs) sends and checks the codes. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly user = signal<Session | null>(read());
  /** True while the sign-in box was opened from the header. */
  readonly asking = signal(false);

  /** Sends a code to a new email. An email verified before is signed in straight away. */
  async sendCode(email: string) {
    const r = await post<Session | { ok: true }>('/api/auth/send-code', { email });
    if ('token' in r) this.keep(r);
  }

  async verify(email: string, code: string) {
    this.keep(await post<Session>('/api/auth/verify-code', { email, code }));
  }

  private keep(s: Session) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage off: signed in until reload */ }
    this.user.set(s);
    this.asking.set(false);
  }

  signOut() {
    try { localStorage.removeItem(KEY); } catch { /* storage off */ }
    this.user.set(null);
  }
}

function read(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Session | null;
    return s?.token && s.expiresAt > Date.now() ? s : null;
  } catch { return null; }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!base) throw new Error('Sign-in is not set up on this site yet.');
  let res: Response;
  try {
    res = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('Could not reach the sign-in server. Please try again.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error ?? 'Sign-in failed. Please try again.');
  return data as T;
}

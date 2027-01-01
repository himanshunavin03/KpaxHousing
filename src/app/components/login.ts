import { Component, inject, output, signal } from '@angular/core';
import { AuthService } from '../core/auth.service';

/** Sign in or register: enter an email, then the 6-digit code sent to it. */
@Component({
  selector: 'kp-login',
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
  <div class="scrim">
    <div class="dlg" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <button class="x" type="button" aria-label="Close" (click)="closed.emit()">×</button>
      @if (!sent()) {
        <h2 id="login-title">Sign in or register</h2>
        <p class="fine">Enter your email to see home details. First time here? We’ll send you a 6-digit code.</p>
        <form (submit)="$event.preventDefault(); send(em.value)">
          <label class="field">Email<input #em type="email" required [value]="email()" placeholder="you@example.com" autocomplete="email"></label>
          <button class="btn primary block" [disabled]="busy()">{{ busy() ? 'Please wait…' : 'Continue' }}</button>
        </form>
      } @else {
        <h2 id="login-title">Check your email</h2>
        <p class="fine">We sent a code to <b>{{ email() }}</b>. It works for 10 minutes. Look in spam too.</p>
        <form (submit)="$event.preventDefault(); check(cd.value)">
          <label class="field">6-digit code<input #cd type="text" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"></label>
          <button class="btn primary block" [disabled]="busy()">{{ busy() ? 'Please wait…' : 'Verify' }}</button>
        </form>
        <p class="fine">
          <button class="link" type="button" [disabled]="busy()" (click)="send(email())">Send a new code</button>
          · <button class="link" type="button" (click)="sent.set(false); error.set('')">Use another email</button>
        </p>
      }
      @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
    </div>
  </div>
  `,
  styles: `
  .scrim { position: fixed; inset: 0; background: rgb(15 20 35 / 55%); display: grid; place-items: center; z-index: 200; padding: 16px; }
  .dlg { background: #fff; border-radius: 14px; width: min(440px, 100%); padding: 28px; display: grid; gap: 14px; position: relative; box-shadow: var(--shadow-lg); }
  .dlg h2 { font-size: 24px; padding-right: 36px; } .dlg form { display: grid; gap: 14px; }
  .x { position: absolute; top: 10px; right: 10px; width: 40px; height: 40px; border-radius: 50%; border: 0; background: var(--soft); font-size: 22px; }
  .fine { color: var(--mute); margin: 0; font-size: 14px; overflow-wrap: anywhere; }
  .link { border: 0; background: none; padding: 0; color: var(--blue); font-weight: 600; }
  .err { margin: 0; color: var(--red); font-size: 14px; }
  `,
})
export class Login {
  private auth = inject(AuthService);
  readonly closed = output<void>();
  email = signal('');
  sent = signal(false);
  busy = signal(false);
  error = signal('');

  send(email: string) {
    this.email.set(email.trim());
    return this.run(async () => { await this.auth.sendCode(this.email()); this.sent.set(true); });
  }
  check(code: string) { return this.run(() => this.auth.verify(this.email(), code)); }

  private async run(work: () => Promise<unknown>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try { await work(); }
    catch (e) { this.error.set((e as Error).message); }
    finally { this.busy.set(false); }
  }
}

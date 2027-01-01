import { Component, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { AiService } from '../core/ai.service';

@Component({
  selector: 'kp-ai-panel',
  template: `
  <div class="panel" role="region" aria-label="AI search">
    <div class="inner">
      <div class="ask" [class.live]="ai.listening()">
        <svg class="spark" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9z"/></svg>
        <input #box [value]="ai.listening() ? ai.partial() : text()" (input)="text.set(box.value)" (keydown.enter)="go()"
          [placeholder]="ai.listening() ? 'Listening… say what you’re looking for' : 'Describe your home: “3 bed house under 600k in River Heights with a garage”'" aria-label="Describe the home you want">
        @if (ai.micReady()) {
          <button class="mic" [class.on]="ai.listening()" (click)="talk()" [attr.aria-label]="ai.listening() ? 'Stop listening' : 'Search by voice'" [attr.aria-pressed]="ai.listening()">
            @if (ai.listening()) { <span class="wave"><i></i><i></i><i></i><i></i></span> }
            @else { <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg> }
          </button>
        }
        <button class="send" (click)="go()" [disabled]="ai.busy()">{{ ai.busy() ? 'Thinking…' : 'Search' }}</button>
      </div>

      @if (ai.result(); as r) {
        <div class="answer" aria-live="polite">
          <div class="who">✦</div>
          <div class="body">
            <p>{{ r.reply }}</p>
            <div class="chips">@for (c of r.chips; track c) { <span>{{ c }}</span> }</div>
          </div>
          <div class="acts">
            @if (ai.voiceReady()) {
              <button class="ic" (click)="ai.speaking() ? ai.stopSpeaking() : ai.speak(r.reply)" [attr.aria-label]="ai.speaking() ? 'Stop reading' : 'Read answer aloud'">
                @if (ai.speaking()) { ■ } @else { <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/></svg> }
              </button>
            }
            <button class="btn sm" (click)="ai.undo()">Undo</button>
          </div>
        </div>
      } @else {
        <div class="tries">
          <span>Try:</span>
          @for (e of examples; track e) { <button (click)="text.set(e); go()">{{ e }}</button> }
        </div>
      }
      <div class="foot">
        <label class="chk sm"><input type="checkbox" [checked]="ai.speakReplies()" (change)="ai.speakReplies.set(!ai.speakReplies())"> Read answers aloud</label>
        <span>{{ ai.engine() === 'local' ? 'Smart parser (connect AI in ai.service.ts)' : 'Powered by Claude' }}</span>
        <button class="close" (click)="ai.stopSpeaking(); closed.emit()">Close</button>
      </div>
    </div>
  </div>
  `,
  styles: `
  .panel { position: absolute; left: 0; right: 0; top: 100%; background: #fff; border-bottom: 1px solid var(--line); box-shadow: 0 16px 30px rgb(16 24 40 / 12%); z-index: 20; }
  .inner { max-width: 980px; margin: 0 auto; padding: 16px 20px 12px; display: grid; gap: 12px; }
  .ask { display: flex; align-items: center; gap: 8px; border: 2px solid transparent; border-radius: 14px; padding: 6px 6px 6px 14px;
    background: linear-gradient(#fff, #fff) padding-box, linear-gradient(120deg, #5b2be0, #163a63, #0aa3c2) border-box; }
  .ask.live { box-shadow: 0 0 0 5px rgb(91 43 224 / 14%); }
  .spark { color: #5b2be0; flex: none; }
  .ask input { flex: 1; border: 0; outline: 0; font-size: 17px; height: 44px; background: none; }
  .mic { width: 46px; height: 46px; border-radius: 50%; border: 0; background: var(--blue-lt); color: var(--blue); display: grid; place-items: center; flex: none; }
  .mic.on { background: #e5383b; color: #fff; animation: pulse 1.4s infinite; }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgb(229 56 59 / 45%) } 100% { box-shadow: 0 0 0 14px rgb(229 56 59 / 0%) } }
  .wave { display: flex; gap: 3px; align-items: center; height: 18px; } .wave i { width: 3px; background: #fff; border-radius: 2px; animation: w .9s infinite ease-in-out; }
  .wave i:nth-child(2) { animation-delay: .15s } .wave i:nth-child(3) { animation-delay: .3s } .wave i:nth-child(4) { animation-delay: .45s }
  @keyframes w { 0%, 100% { height: 4px } 50% { height: 18px } }
  .send { height: 46px; border: 0; border-radius: 10px; padding: 0 20px; font-weight: 700; color: #fff; background: linear-gradient(120deg, #5b2be0, #163a63); flex: none; }
  .send:disabled { opacity: .7; }
  .tries { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 14px; color: var(--mute); }
  .tries button { border: 1px solid var(--line-2); background: #fff; border-radius: 99px; padding: 7px 12px; font-size: 13px; color: var(--ink-2); }
  .tries button:hover { border-color: var(--blue); color: var(--blue); }
  .answer { display: flex; gap: 12px; align-items: flex-start; background: #f6f3ff; border-radius: 12px; padding: 12px 14px; }
  .who { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; color: #fff; background: linear-gradient(120deg, #5b2be0, #163a63); flex: none; }
  .body { flex: 1; } .body p { margin: 4px 0 8px; font-size: 15px; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px; } .chips span { background: #fff; border: 1px solid #d9d0ff; color: #4a24b8; border-radius: 99px; padding: 3px 10px; font-size: 13px; font-weight: 600; }
  .acts { display: flex; gap: 6px; align-items: center; } .ic { width: 36px; height: 36px; border-radius: 50%; border: 1px solid var(--line-2); background: #fff; display: grid; place-items: center; }
  .foot { display: flex; align-items: center; gap: 14px; font-size: 12px; color: var(--mute); }
  .foot .chk { font-size: 13px; min-height: 28px; } .foot span { margin-left: auto; }
  .close { border: 0; background: none; color: var(--blue); font-weight: 700; height: 32px; }
  @media (max-width: 760px) {
    .inner { padding: 12px; } .ask input { font-size: 16px; } .send { padding: 0 12px; }
    .answer { flex-wrap: wrap; } .acts { width: 100%; justify-content: flex-end; } .foot span { display: none; } .foot .close { margin-left: auto; }
  }
  `,
})
export class AiPanel {
  ai = inject(AiService);
  seed = input('');
  closed = output<void>();
  text = signal('');
  box = viewChild<ElementRef<HTMLInputElement>>('box');
  examples = [
    '3 bedroom house under 600k with a garage',
    'Condo downtown under 400k',
    'Family home in Bridgwater with a basement',
    'Rent a 2 bed apartment under $2,000',
    'Cheapest bungalow with A/C',
  ];
  constructor() {
    afterNextRender(() => { if (this.seed()) this.text.set(this.seed()); this.box()?.nativeElement.focus(); });
  }
  go() { this.ai.run(this.text()); }
  talk() { this.ai.listen(heard => { this.text.set(heard); this.ai.run(heard); }); }
}

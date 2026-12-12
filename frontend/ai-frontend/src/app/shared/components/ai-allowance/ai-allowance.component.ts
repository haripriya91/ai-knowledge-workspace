import {
  Component,
  EventEmitter,
  Input,
  OnInit,
  Output,
  inject,
} from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { InfoTipComponent } from '../info-tip/info-tip.component';
export interface AccountAllowance {
  dailyLimit: number;
  remaining?: number;
  resetAt: string;
  inputTokenLimit: number;
  registrationEnabled?: boolean;
  privacyNoticeVersion?: string;
}
@Component({
  selector: 'app-ai-allowance',
  imports: [InfoTipComponent],
  host: { '[class.fetch-only]': '!showNotice && !error' },
  template: `@if (showNotice) {
      <aside class="allowance" aria-label="Daily AI limit">
        @if (info) {
          <div class="allowance-top">
            <span
              ><strong
                >Daily AI limit: {{ info.dailyLimit }}
                {{ info.dailyLimit === 1 ? 'use' : 'uses' }}</strong
              ><span class="remaining"
                >{{ info.remaining }}
                {{ info.remaining === 1 ? 'use' : 'uses' }} remaining
                today</span
              ></span
            ><app-info-tip label="How your daily AI limit works"
              >Creating a summary, answering a chat question, or generating
              flashcards or a quiz each counts as one use. Opening something
              you’ve already created doesn’t count again.</app-info-tip
            >
          </div>
          <p>Resets at {{ resetLabel }}.</p>
        } @else if (error) {
          <p role="status">
            Your daily AI limit could not be loaded.
            <button type="button" class="text-button" (click)="load()">
              Try again
            </button>
          </p>
        } @else {
          <p role="status">Checking your daily AI limit…</p>
        }
      </aside>
    } @else if (error) {
      <p role="status" class="lookup-error">
        Account information could not be loaded.
        <button type="button" class="text-button" (click)="load()">
          Try again
        </button>
      </p>
    }`,
  styleUrl: './ai-allowance.component.css',
})
export class AiAllowanceComponent implements OnInit {
  private http = inject(HttpClient);
  @Input() authenticated = false;
  @Input() showNotice = true;
  @Output() loaded = new EventEmitter<AccountAllowance>();
  info: AccountAllowance | null = null;
  error = false;
  resetLabel = '';
  ngOnInit() {
    this.load();
  }
  load() {
    this.error = false;
    this.http
      .get<AccountAllowance>(
        this.authenticated ? '/api/ai/usage' : '/api/auth/registration-info',
      )
      .subscribe({
        next: (info) => {
          if (!Number.isSafeInteger(info.dailyLimit) || !info.resetAt) {
            this.error = true;
            return;
          }
          this.info = info;
          this.resetLabel = new Intl.DateTimeFormat(undefined, {
            hour: '2-digit',
            minute: '2-digit',
            timeZoneName: 'short',
          }).format(new Date(info.resetAt));
          this.loaded.emit(info);
        },
        error: () => (this.error = true),
      });
  }
}

import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { AgendaService } from './agenda.service';
import { addDays, dayOf, endOfDay, formatDayLong, formatTime, startOfDay } from './agenda-time';
import { Cupo } from './models/agenda.model';

export interface ChosenSlot {
  profesionalId: string;
  inicio: string;
}

/**
 * Free slots of a site for a service, day by day (`GET /disponibilidad`). The API computes them (schedule − absences −
 * appointments − holidays); this only shows them and reports the one the person picks. Slots in the past are not offered.
 */
@Component({
  selector: 'app-slot-picker',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="move(-1)">
        {{ 'agenda.slots.previous' | translate }}
      </button>
      <strong role="status" aria-live="polite">{{ label() }}</strong>
      <button type="button" class="min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="move(1)">
        {{ 'agenda.slots.next' | translate }}
      </button>
    </div>

    @if (state() === 'loading') {
      <p role="status">{{ 'agenda.loading' | translate }}</p>
    } @else if (state() === 'error') {
      <p class="text-red-700" role="alert">{{ 'agenda.slots.error' | translate }}</p>
    } @else if (slots().length === 0) {
      <p role="status">{{ 'agenda.slots.none' | translate }}</p>
    } @else {
      <ul class="mt-2 flex flex-wrap gap-2" [attr.aria-label]="'agenda.slots.list' | translate">
        @for (slot of slots(); track slot.profesionalId + slot.desde) {
          <li>
            <button
              type="button"
              class="min-h-11 min-w-20 rounded-xl border px-3 font-semibold"
              [class.bg-fv-teal]="isChosen(slot)"
              [class.text-white]="isChosen(slot)"
              [class.border-fv-line]="!isChosen(slot)"
              [attr.aria-pressed]="isChosen(slot)"
              (click)="choose(slot)"
            >
              {{ time(slot.desde) }}
              @if (showProfessional()) {
                <span class="block text-xs font-normal">{{ professionalName()(slot.profesionalId) }}</span>
              }
            </button>
          </li>
        }
      </ul>
    }
  `,
})
export class SlotPickerComponent {
  private readonly service = inject(AgendaService);

  readonly sedeId = input.required<string>();
  readonly servicioId = input.required<string>();
  readonly profesional = input<string | undefined>(undefined);
  readonly showProfessional = input(true);
  readonly professionalName = input<(id: string) => string>(() => '');
  /** The day the picker starts on (`YYYY-MM-DD`); today when empty. */
  readonly startDay = input<string | undefined>(undefined);
  readonly chosen = output<ChosenSlot>();

  protected readonly day = signal(dayOf(new Date()));
  protected readonly slots = signal<Cupo[]>([]);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private readonly selected = signal<string | null>(null);
  private requests = 0;

  constructor() {
    effect(() => {
      const start = this.startDay();
      if (start) this.day.set(start);
    });
    effect(() => {
      // reload whenever the site, the service, the professional or the day change
      void this.load(this.sedeId(), this.servicioId(), this.profesional(), this.day());
    });
  }

  protected label(): string {
    return formatDayLong(this.day());
  }

  protected time(instant: string): string {
    return formatTime(instant);
  }

  protected move(days: number): void {
    this.day.update((d) => addDays(d, days));
  }

  protected isChosen(slot: Cupo): boolean {
    return this.selected() === slot.profesionalId + slot.desde;
  }

  protected choose(slot: Cupo): void {
    this.selected.set(slot.profesionalId + slot.desde);
    this.chosen.emit({ profesionalId: slot.profesionalId, inicio: slot.desde });
  }

  private async load(sedeId: string, servicioId: string, profesional: string | undefined, day: string): Promise<void> {
    const request = ++this.requests;
    this.state.set('loading');
    try {
      const found = await this.service.slots({
        sedeId,
        servicioId,
        profesional,
        desde: startOfDay(day).toISOString(),
        hasta: endOfDay(day).toISOString(),
      });
      // an older answer must not replace a newer one when the person moves quickly between days
      if (request !== this.requests) return;
      this.slots.set([...found].sort((a, b) => a.desde.localeCompare(b.desde)));
      this.state.set('ready');
    } catch {
      if (request !== this.requests) return;
      this.state.set('error');
    }
  }
}

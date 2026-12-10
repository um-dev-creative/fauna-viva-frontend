import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Site } from '../../core/clinic/models/clinic.model';
import { AgendaService } from './agenda.service';
import { addDays, dayOf, endOfDay, formatDayLong, formatTime, startOfDay, weekOf } from './agenda-time';
import { AgendaLookups } from './lookups';
import { Cita } from './models/agenda.model';
import { STAFF } from './permisos';

type View = 'day' | 'week';
type LoadState = 'loading' | 'ready' | 'error';

interface DayGroup {
  day: string;
  citas: Cita[];
}

/**
 * The agenda: the appointments of a day or a week, by site and professional (`GET /calendario`). A guardian sees the
 * upcoming appointments of their own patients (`GET /me/citas`). Every appointment opens its own page.
 */
@Component({
  selector: 'app-agenda',
  imports: [FormsModule, RouterLink, TranslatePipe],
  providers: [AgendaLookups],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="font-display text-3xl font-bold">{{ 'agenda.title' | translate }}</h1>
      <a routerLink="nueva" class="ml-auto inline-flex min-h-11 items-center rounded-xl bg-fv-teal px-4 font-semibold text-white">
        {{ 'agenda.book' | translate }}
      </a>
    </div>

    @if (!guardianView) {
      <div class="mt-4 flex flex-wrap items-end gap-3">
        <div class="flex gap-2" role="group" [attr.aria-label]="'agenda.nav.group' | translate">
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="move(-1)">
            {{ 'agenda.nav.previous' | translate }}
          </button>
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="today()">
            {{ 'agenda.nav.today' | translate }}
          </button>
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="move(1)">
            {{ 'agenda.nav.next' | translate }}
          </button>
        </div>
        <div class="flex gap-2" role="group" [attr.aria-label]="'agenda.view.group' | translate">
          @for (v of views; track v) {
            <button
              type="button"
              class="min-h-11 rounded-xl border px-3 font-semibold"
              [class.bg-fv-teal]="view() === v"
              [class.text-white]="view() === v"
              [class.border-fv-line]="view() !== v"
              [attr.aria-pressed]="view() === v"
              (click)="setView(v)"
            >
              {{ 'agenda.view.' + v | translate }}
            </button>
          }
        </div>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'agenda.filters.site' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" [ngModel]="siteId()" (ngModelChange)="setSite($event)">
            <option value="">{{ 'agenda.filters.all' | translate }}</option>
            @for (s of sites(); track s.id) {
              <option [value]="s.id">{{ s.nombre }}</option>
            }
          </select>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'agenda.filters.professional' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" [ngModel]="professional()" (ngModelChange)="setProfessional($event)">
            <option value="">{{ 'agenda.filters.all' | translate }}</option>
            @for (p of professionals(); track p.id) {
              <option [value]="p.id">{{ p.nombre }}</option>
            }
          </select>
        </label>
      </div>
      <p class="mt-3 font-semibold" role="status" aria-live="polite">{{ rangeLabel() }}</p>
    }

    @switch (state()) {
      @case ('loading') {
        <p class="mt-3" role="status">{{ 'agenda.loading' | translate }}</p>
      }
      @case ('error') {
        <p class="mt-3 text-red-700" role="alert">{{ 'agenda.loadError' | translate }}</p>
      }
      @default {
        @if (groups().length === 0) {
          <p class="mt-3" role="status">{{ (guardianView ? 'agenda.noneMine' : 'agenda.none') | translate }}</p>
        }
        @for (g of groups(); track g.day) {
          <section class="mt-4" [attr.aria-labelledby]="'day-' + g.day">
            <h2 class="font-display text-xl font-bold capitalize" [id]="'day-' + g.day">{{ dayLabel(g.day) }}</h2>
            <ul class="mt-2 flex flex-col gap-2">
              @for (c of g.citas; track c.id) {
                <li class="rounded-xl border border-fv-line bg-fv-card">
                  <a class="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2" [routerLink]="[c.id]">
                    <strong>{{ time(c.inicio) }} – {{ time(c.fin) }}</strong>
                    <span>{{ lookups.patientName(c.pacienteId) }}</span>
                    <span>{{ lookups.serviceName(c.servicioId) }}</span>
                    @if (!guardianView) {
                      <span>{{ lookups.professionalName(c.profesionalId) }}</span>
                    }
                    <span class="ml-auto rounded-full bg-fv-mint px-2 py-1 text-sm font-semibold">
                      {{ 'agenda.estado.' + c.estado | translate }}
                    </span>
                  </a>
                </li>
              }
            </ul>
          </section>
        }
      }
    }
  `,
})
export class AgendaComponent {
  private readonly service = inject(AgendaService);
  private readonly clinic = inject(ClinicService);
  protected readonly lookups = inject(AgendaLookups);

  protected readonly guardianView = !this.clinic.hasAnyRole(STAFF);
  protected readonly views: readonly View[] = ['day', 'week'];
  protected readonly view = signal<View>('day');
  protected readonly anchor = signal(dayOf(new Date()));
  protected readonly siteId = signal('');
  protected readonly professional = signal('');
  protected readonly state = signal<LoadState>('loading');
  private readonly citas = signal<Cita[]>([]);
  private requests = 0;

  protected readonly sites = computed<Site[]>(() => this.clinic.active()?.sedes ?? []);
  protected readonly professionals = computed(() =>
    this.lookups.professionals().filter((p) => p.estado === 'ACTIVO' && p.roles.some((r) => r === 'VETERINARIO' || r === 'TECNICO')),
  );
  protected readonly days = computed(() => (this.view() === 'week' ? weekOf(this.anchor()) : [this.anchor()]));
  protected readonly rangeLabel = computed(() => {
    const days = this.days();
    return days.length === 1 ? formatDayLong(days[0]) : `${formatDayLong(days[0])} – ${formatDayLong(days[6])}`;
  });
  protected readonly groups = computed<DayGroup[]>(() => {
    const byDay = new Map<string, Cita[]>();
    [...this.citas()]
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .forEach((c) => byDay.set(dayOf(c.inicio), [...(byDay.get(dayOf(c.inicio)) ?? []), c]));
    return [...byDay.entries()].map(([day, citas]) => ({ day, citas }));
  });

  constructor() {
    void this.start();
  }

  protected time = formatTime;
  protected dayLabel = formatDayLong;

  protected move(direction: -1 | 1): Promise<void> {
    this.anchor.update((d) => addDays(d, direction * (this.view() === 'week' ? 7 : 1)));
    return this.load();
  }

  protected today(): Promise<void> {
    this.anchor.set(dayOf(new Date()));
    return this.load();
  }

  protected setView(view: View): Promise<void> {
    this.view.set(view);
    return this.load();
  }

  protected setSite(id: string): Promise<void> {
    this.siteId.set(id);
    return this.load();
  }

  protected setProfessional(id: string): Promise<void> {
    this.professional.set(id);
    return this.load();
  }

  private async start(): Promise<void> {
    await this.lookups.loadCatalogs();
    await this.load();
  }

  private async load(): Promise<void> {
    const request = ++this.requests;
    this.state.set('loading');
    try {
      let found: Cita[];
      if (this.guardianView) {
        const [citas, mine] = await Promise.all([this.service.mine(), this.service.myPatients().catch(() => [])]);
        found = citas;
        await this.lookups.learnPatients(
          found.map((c) => c.pacienteId),
          mine,
        );
      } else {
        const days = this.days();
        found = await this.service.calendar({
          desde: startOfDay(days[0]).toISOString(),
          hasta: endOfDay(days[days.length - 1]).toISOString(),
          sedeId: this.siteId() || undefined,
          profesional: this.professional() || undefined,
        });
        await this.lookups.learnPatients(found.map((c) => c.pacienteId));
      }
      // an older answer must not replace a newer one when the person moves quickly between days
      if (request !== this.requests) return;
      this.citas.set(found);
      this.state.set('ready');
    } catch {
      if (request === this.requests) this.state.set('error');
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Site } from '../../core/clinic/models/clinic.model';
import { AgendaService } from './agenda.service';
import { AgendaLookups } from './lookups';
import { PacienteResumen, ReglasCita, Servicio } from './models/agenda.model';
import { STAFF } from './permisos';
import { ChosenSlot, SlotPickerComponent } from './slot-picker.component';

const problemDetail = (error: unknown): string | undefined => {
  const detail = (error as { error?: { detail?: unknown } } | null)?.error?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail : undefined;
};

/**
 * Book an appointment: a site, a service, a patient and one of the free slots the API offers. The staff searches any patient of
 * the clinic; a guardian chooses among their own. The booking carries an `Idempotency-Key` that is reused when the same
 * attempt is retried (a lost answer), so a retry never books twice; choosing another slot starts a new attempt.
 */
@Component({
  selector: 'app-cita-booking',
  imports: [FormsModule, RouterLink, TranslatePipe, SlotPickerComponent],
  providers: [AgendaLookups],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink=".." class="inline-flex min-h-11 items-center underline">{{ 'agenda.detail.back' | translate }}</a>
    <h1 class="font-display text-3xl font-bold">{{ 'agenda.booking.title' | translate }}</h1>

    @if (state() === 'loading') {
      <p role="status">{{ 'agenda.loading' | translate }}</p>
    } @else if (state() === 'error') {
      <p class="text-red-700" role="alert">{{ 'agenda.loadError' | translate }}</p>
    } @else {
      @if (rules()?.textoCancelacion; as text) {
        <p class="mt-2 rounded-xl border border-fv-line bg-fv-card px-3 py-2">{{ text }}</p>
      }
      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'agenda.booking.site' | translate }} *</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" [ngModel]="siteId()" (ngModelChange)="siteId.set($event); resetSlot()">
            <option value="">{{ 'agenda.booking.choose' | translate }}</option>
            @for (s of sites(); track s.id) {
              <option [value]="s.id">{{ s.nombre }}</option>
            }
          </select>
        </label>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'agenda.booking.service' | translate }} *</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" [ngModel]="serviceId()" (ngModelChange)="serviceId.set($event); resetSlot()">
            <option value="">{{ 'agenda.booking.choose' | translate }}</option>
            @for (s of services(); track s.id) {
              <option [value]="s.id">{{ s.nombre }} ({{ s.duracionMinutos }} min)</option>
            }
          </select>
        </label>

        <fieldset class="flex flex-col gap-2 md:col-span-2">
          <legend class="text-sm font-semibold">{{ 'agenda.booking.patient' | translate }} *</legend>
          @if (patient(); as p) {
            <p>
              <strong>{{ p.nombre }}</strong>
              <button type="button" class="ml-2 min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="patient.set(null)">
                {{ 'agenda.booking.change' | translate }}
              </button>
            </p>
          } @else if (guardianView) {
            @if (ownPatients().length === 0) {
              <p role="status">{{ 'agenda.booking.noOwnPatients' | translate }}</p>
            }
            <ul>
              @for (p of ownPatients(); track p.id) {
                <li><button type="button" class="min-h-11 text-left underline" (click)="patient.set(p)">{{ p.nombre }}</button></li>
              }
            </ul>
          } @else {
            <div class="flex gap-2">
              <input
                class="min-h-11 flex-1 rounded-xl border border-fv-line bg-fv-card px-3"
                type="search"
                [attr.aria-label]="'agenda.booking.searchPatient' | translate"
                [placeholder]="'agenda.booking.searchPatient' | translate"
                [(ngModel)]="query"
                (keydown.enter)="$event.preventDefault(); search()"
              />
              <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="search()">
                {{ 'agenda.booking.search' | translate }}
              </button>
            </div>
            @if (searched() && results().length === 0) {
              <p role="status">{{ 'agenda.booking.noPatients' | translate }}</p>
            }
            <ul>
              @for (p of results(); track p.id) {
                <li><button type="button" class="min-h-11 text-left underline" (click)="patient.set(p)">{{ p.nombre }}</button></li>
              }
            </ul>
          }
        </fieldset>
      </div>

      @if (siteId() && serviceId()) {
        <section class="mt-4" [attr.aria-label]="'agenda.booking.slot' | translate">
          <h2 class="font-display text-xl font-bold">{{ 'agenda.booking.slot' | translate }} *</h2>
          <app-slot-picker [sedeId]="siteId()" [servicioId]="serviceId()" [professionalName]="lookups.professionalName" (chosen)="slot.set($event); attemptKey = null" />
        </section>
      }

      <label class="mt-4 flex flex-col gap-1">
        <span class="text-sm font-semibold">{{ 'agenda.booking.reason' | translate }}</span>
        <textarea class="min-h-24 rounded-xl border border-fv-line bg-fv-card px-3 py-2" maxlength="500" [(ngModel)]="reason"></textarea>
      </label>

      <p class="min-h-6 text-sm text-red-700" role="alert" aria-live="assertive">{{ error() }}</p>
      <button type="button" class="min-h-11 rounded-xl bg-fv-teal px-6 font-semibold text-white disabled:opacity-60" [disabled]="busy()" (click)="submit()">
        {{ 'agenda.booking.submit' | translate }}
      </button>
    }
  `,
})
export class CitaBookingComponent {
  private readonly service = inject(AgendaService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly clinic = inject(ClinicService);
  protected readonly lookups = inject(AgendaLookups);

  protected readonly guardianView = !this.clinic.hasAnyRole(STAFF);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly rules = signal<ReglasCita | null>(null);
  protected readonly services = signal<Servicio[]>([]);
  protected readonly siteId = signal('');
  protected readonly serviceId = signal('');
  protected readonly patient = signal<PacienteResumen | null>(null);
  protected readonly slot = signal<ChosenSlot | null>(null);
  protected readonly results = signal<PacienteResumen[]>([]);
  protected readonly searched = signal(false);
  protected readonly ownPatients = signal<PacienteResumen[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected query = '';
  protected reason = '';
  /** Identifies this attempt: kept while the same booking is retried, dropped when the slot changes. */
  protected attemptKey: string | null = null;

  protected readonly sites = computed<Site[]>(() => this.clinic.active()?.sedes ?? []);

  constructor() {
    void this.load();
  }

  protected resetSlot(): void {
    this.slot.set(null);
    this.attemptKey = null;
  }

  protected async search(): Promise<void> {
    if (this.query.trim() === '') return;
    this.results.set(await this.service.searchPatients(this.query).catch(() => []));
    this.searched.set(true);
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    const chosen = this.slot();
    const patient = this.patient();
    if (!this.siteId() || !this.serviceId() || !patient || !chosen) {
      this.error.set(this.translate.instant('agenda.booking.incomplete'));
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.attemptKey ??= crypto.randomUUID();
    try {
      const booked = await this.service.book(
        {
          sedeId: this.siteId(),
          servicioId: this.serviceId(),
          pacienteId: patient.id,
          profesionalId: chosen.profesionalId,
          inicio: chosen.inicio,
          motivo: this.reason.trim() || null,
        },
        this.attemptKey,
      );
      await this.router.navigate(['/agenda', booked.id]);
    } catch (error) {
      // a refusal is final for this slot (it was taken, the rules say no): the next try is a new attempt
      if ((error as { status?: number }).status !== 0) this.attemptKey = null;
      this.error.set(problemDetail(error) ?? this.translate.instant('agenda.booking.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const [services, rules, own] = await Promise.all([
        this.service.services(),
        this.service.rules().catch(() => null),
        this.guardianView ? this.service.myPatients() : Promise.resolve([] as PacienteResumen[]),
        this.lookups.loadCatalogs(),
      ]);
      this.services.set(services.filter((s) => s.activo));
      this.rules.set(rules);
      const clinicId = this.clinic.active()?.id;
      this.ownPatients.set(own.filter((p) => p.clinicaId === clinicId));
      if (this.sites().length === 1) this.siteId.set(this.sites()[0].id);
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }
}

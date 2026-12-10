import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Accion, AgendaService } from './agenda.service';
import { dayOf, formatDayLong, formatTime } from './agenda-time';
import { AgendaLookups } from './lookups';
import { Cita, EventoCita, ReglasCita } from './models/agenda.model';
import { CLINICAL, DESK, STAFF } from './permisos';
import { ChosenSlot, SlotPickerComponent } from './slot-picker.component';

type LoadState = 'loading' | 'ready' | 'notFound' | 'error';
type Panel = 'none' | 'cancel' | 'reschedule';

const problemDetail = (error: unknown): string | undefined => {
  const detail = (error as { error?: { detail?: unknown } } | null)?.error?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail : undefined;
};

/**
 * One appointment and what can be done with it. The buttons follow the state machine of the API (a request that does not
 * apply is refused with `409` anyway) and the role of the person; every change carries the version that was read
 * (`If-Match`), so two people editing the same appointment cannot overwrite each other.
 */
@Component({
  selector: 'app-cita-detail',
  imports: [FormsModule, RouterLink, TranslatePipe, SlotPickerComponent],
  providers: [AgendaLookups],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink=".." class="inline-flex min-h-11 items-center underline">{{ 'agenda.detail.back' | translate }}</a>

    @switch (state()) {
      @case ('loading') {
        <p role="status">{{ 'agenda.loading' | translate }}</p>
      }
      @case ('notFound') {
        <p role="alert">{{ 'agenda.detail.notFound' | translate }}</p>
      }
      @case ('error') {
        <p class="text-red-700" role="alert">{{ 'agenda.loadError' | translate }}</p>
      }
    }

    @if (cita(); as c) {
      <h1 class="font-display text-3xl font-bold">{{ lookups.patientName(c.pacienteId) }}</h1>
      <p>
        <span class="rounded-full bg-fv-mint px-2 py-1 text-sm font-semibold">{{ 'agenda.estado.' + c.estado | translate }}</span>
      </p>
      <dl class="mt-3 grid gap-x-6 gap-y-2 md:grid-cols-2">
        <div>
          <dt class="text-sm font-semibold">{{ 'agenda.detail.when' | translate }}</dt>
          <dd class="capitalize">{{ dayLabel(c.inicio) }}, {{ time(c.inicio) }} – {{ time(c.fin) }}</dd>
        </div>
        <div>
          <dt class="text-sm font-semibold">{{ 'agenda.detail.service' | translate }}</dt>
          <dd>{{ lookups.serviceName(c.servicioId) }}</dd>
        </div>
        <div>
          <dt class="text-sm font-semibold">{{ 'agenda.detail.professional' | translate }}</dt>
          <dd>{{ lookups.professionalName(c.profesionalId) }}</dd>
        </div>
        @if (c.motivo) {
          <div>
            <dt class="text-sm font-semibold">{{ 'agenda.detail.reason' | translate }}</dt>
            <dd>{{ c.motivo }}</dd>
          </div>
        }
      </dl>

      <p class="min-h-6 text-sm text-red-700" role="alert" aria-live="assertive">{{ actionError() }}</p>

      <section class="mt-3 flex flex-wrap gap-2" [attr.aria-label]="'agenda.detail.actions' | translate">
        @for (a of simpleActions(); track a) {
          <button type="button" class="min-h-11 rounded-xl bg-fv-teal px-4 font-semibold text-white disabled:opacity-60" [disabled]="busy()" (click)="run(a)">
            {{ 'agenda.actions.' + a | translate }}
          </button>
        }
        @if (canChange()) {
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="open('reschedule')">
            {{ 'agenda.actions.reprogramar' | translate }}
          </button>
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="open('cancel')">
            {{ 'agenda.actions.cancelar' | translate }}
          </button>
        }
        <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="download()">
          {{ 'agenda.detail.ics' | translate }}
        </button>
      </section>

      @if (panel() === 'cancel') {
        <section class="mt-4 rounded-xl border border-fv-line bg-fv-card p-3" [attr.aria-label]="'agenda.actions.cancelar' | translate">
          @if (rules()?.textoCancelacion; as text) {
            <p>{{ text }}</p>
          }
          @if (rules(); as r) {
            <p class="text-sm">{{ 'agenda.cancel.deadline' | translate: { hours: r.plazoCancelacionHoras } }}</p>
          }
          <label class="mt-2 flex flex-col gap-1">
            <span class="text-sm font-semibold">{{ 'agenda.cancel.reason' | translate }}</span>
            <textarea class="min-h-24 rounded-xl border border-fv-line bg-fv-card px-3 py-2" maxlength="500" [(ngModel)]="reason"></textarea>
          </label>
          <div class="mt-2 flex gap-2">
            <button type="button" class="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white disabled:opacity-60" [disabled]="busy()" (click)="confirmCancel()">
              {{ 'agenda.cancel.confirm' | translate }}
            </button>
            <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="open('none')">
              {{ 'agenda.cancel.keep' | translate }}
            </button>
          </div>
        </section>
      }

      @if (panel() === 'reschedule') {
        <section class="mt-4 rounded-xl border border-fv-line bg-fv-card p-3" [attr.aria-label]="'agenda.actions.reprogramar' | translate">
          @if (rules(); as r) {
            <p class="text-sm">{{ 'agenda.reschedule.deadline' | translate: { hours: r.plazoReprogramacionHoras } }}</p>
          }
          <app-slot-picker
            [sedeId]="c.sedeId"
            [servicioId]="c.servicioId"
            [startDay]="startDay()"
            [professionalName]="lookups.professionalName"
            (chosen)="slot.set($event)"
          />
          <label class="mt-2 flex flex-col gap-1">
            <span class="text-sm font-semibold">{{ 'agenda.cancel.reason' | translate }}</span>
            <textarea class="min-h-24 rounded-xl border border-fv-line bg-fv-card px-3 py-2" maxlength="500" [(ngModel)]="reason"></textarea>
          </label>
          <div class="mt-2 flex gap-2">
            <button type="button" class="min-h-11 rounded-xl bg-fv-teal px-4 font-semibold text-white disabled:opacity-60" [disabled]="busy() || !slot()" (click)="confirmReschedule()">
              {{ 'agenda.reschedule.confirm' | translate }}
            </button>
            <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="open('none')">
              {{ 'agenda.cancel.keep' | translate }}
            </button>
          </div>
        </section>
      }

      @if (history().length > 0) {
        <section class="mt-6">
          <h2 class="font-display text-xl font-bold">{{ 'agenda.history.title' | translate }}</h2>
          <ol class="mt-2 flex flex-col gap-1">
            @for (e of history(); track e.en + e.accion) {
              <li>
                {{ eventText(e) }}
                @if (e.motivo) {
                  — {{ e.motivo }}
                }
              </li>
            }
          </ol>
        </section>
      }
    }
  `,
})
export class CitaDetailComponent {
  private readonly service = inject(AgendaService);
  private readonly translate = inject(TranslateService);
  private readonly clinic = inject(ClinicService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly lookups = inject(AgendaLookups);

  private readonly isStaff = this.clinic.hasAnyRole(STAFF);
  private readonly isDesk = this.clinic.hasAnyRole(DESK);
  private readonly isClinical = this.clinic.hasAnyRole(CLINICAL);

  protected readonly state = signal<LoadState>('loading');
  protected readonly cita = signal<Cita | null>(null);
  protected readonly history = signal<EventoCita[]>([]);
  protected readonly rules = signal<ReglasCita | null>(null);
  protected readonly panel = signal<Panel>('none');
  protected readonly slot = signal<ChosenSlot | null>(null);
  protected readonly busy = signal(false);
  protected readonly actionError = signal('');
  protected reason = '';

  protected readonly startDay = computed(() => (this.cita() ? dayOf(this.cita()!.inicio) : undefined));

  /** The one-click actions of the current state that this role may take. */
  protected readonly simpleActions = computed<Accion[]>(() => {
    switch (this.cita()?.estado) {
      case 'SOLICITADA':
        return ['confirmar'];
      case 'CONFIRMADA':
        return [...(this.isStaff ? (['llegada'] as Accion[]) : []), ...(this.isDesk ? (['inasistencia'] as Accion[]) : [])];
      case 'EN_SALA_ESPERA':
        return this.isStaff ? ['iniciar'] : [];
      case 'EN_ATENCION':
        return this.isClinical ? ['atender'] : [];
      default:
        return [];
    }
  });

  protected readonly canChange = computed(() => this.cita()?.estado === 'SOLICITADA' || this.cita()?.estado === 'CONFIRMADA');

  protected time = formatTime;
  protected dayLabel = (instant: string): string => formatDayLong(dayOf(instant));

  constructor() {
    void this.load();
  }

  protected open(panel: Panel): void {
    this.panel.set(panel);
    this.reason = '';
    this.slot.set(null);
    this.actionError.set('');
  }

  protected run(action: Accion): Promise<void> {
    return this.change((c) => this.service.act(c, action));
  }

  protected confirmCancel(): Promise<void> {
    return this.change((c) => this.service.cancel(c, this.reason.trim() || null));
  }

  protected confirmReschedule(): Promise<void> {
    const chosen = this.slot();
    return chosen ? this.change((c) => this.service.reschedule(c, chosen.profesionalId, chosen.inicio, this.reason.trim() || null)) : Promise.resolve();
  }

  /** Saves the appointment as a file; the link cannot carry the clinic header, so it is fetched and downloaded here. */
  protected async download(): Promise<void> {
    try {
      const text = await this.service.ics(this.id);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cita.ics';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.actionError.set(this.translate.instant('agenda.detail.icsFailed'));
    }
  }

  protected eventText(e: EventoCita): string {
    const when = `${formatDayLong(dayOf(e.en))} ${formatTime(e.en)}`;
    return `${when}: ${this.translate.instant('agenda.history.action.' + e.accion)}`;
  }

  private async change(action: (c: Cita) => Promise<Cita>): Promise<void> {
    const current = this.cita();
    if (!current || this.busy()) return;
    this.busy.set(true);
    this.actionError.set('');
    try {
      this.cita.set(await action(current));
      this.panel.set('none');
      await this.loadHistory();
    } catch (error) {
      // 403, 412, 429 and 5xx are explained by the interceptor; the rest says why in the API's words (deadline, state, slot taken)
      this.actionError.set(problemDetail(error) ?? this.translate.instant('agenda.detail.actionFailed'));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const cita = await this.service.get(this.id);
      this.cita.set(cita);
      // a guardian cannot read a patient by id (`/pacientes/{id}` is for the staff): their own list holds the name
      const own = this.isStaff ? undefined : await this.service.myPatients().catch(() => []);
      await Promise.all([this.lookups.loadCatalogs(), this.lookups.learnPatients([cita.pacienteId], own), this.loadRules(), this.loadHistory()]);
      this.state.set('ready');
    } catch (error) {
      this.state.set((error as { status?: number }).status === 404 ? 'notFound' : 'error');
    }
  }

  private async loadRules(): Promise<void> {
    this.rules.set(await this.service.rules().catch(() => null));
  }

  private async loadHistory(): Promise<void> {
    this.history.set(this.isStaff ? await this.service.history(this.id).catch(() => []) : []);
  }
}

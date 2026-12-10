import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ClinicService } from '../../core/clinic/clinic.service';
import { FvDayPipe } from '../../core/format/format.pipes';
import { Alerta, EstadoPaciente, Paciente, PacientePropio, TIPOS_ALERTA, TipoAlerta, Vinculo } from './models/paciente.model';
import { ageText, problemDetail } from './paciente-util';
import { PacientesService } from './pacientes.service';
import { CLINICAL, MAY_WRITE, STAFF } from './permisos';

type LoadState = 'loading' | 'ready' | 'notFound' | 'error';
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * One patient. The clinical alerts are in the header because whoever works with the animal must see them first. Staff read
 * and correct the file; the clinical staff manage the alerts; a guardian sees only the basics of their own patient.
 */
@Component({
  selector: 'app-paciente-detail',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe, FvDayPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink=".." class="inline-flex min-h-11 items-center underline">{{ 'pacientes.detail.back' | translate }}</a>

    @switch (state()) {
      @case ('loading') {
        <p role="status">{{ 'pacientes.loading' | translate }}</p>
      }
      @case ('notFound') {
        <p role="alert">{{ 'pacientes.detail.notFound' | translate }}</p>
      }
      @case ('error') {
        <p class="text-red-700" role="alert">{{ 'pacientes.loadError' | translate }}</p>
      }
    }

    @if (patient(); as p) {
      <header class="mt-2 flex flex-wrap items-center gap-4">
        @if (photoUrl(); as url) {
          <img [src]="url" [alt]="'pacientes.detail.photoAlt' | translate: { name: p.nombre }" class="h-24 w-24 rounded-xl object-cover" />
        }
        <div>
          <h1 class="font-display text-3xl font-bold">{{ p.nombre }}</h1>
          <p>
            <span class="rounded-full bg-fv-mint px-2 py-1 text-sm font-semibold">{{ 'pacientes.estado.' + p.estado | translate }}</span>
            @if (age(); as a) {
              <span class="ml-2">{{ a }}</span>
            }
          </p>
        </div>
      </header>

      @if (activeAlerts().length > 0) {
        <section class="mt-3 rounded-xl border border-amber-400 bg-amber-50 p-3" [attr.aria-label]="'pacientes.alerts.title' | translate">
          <ul class="flex flex-col gap-1">
            @for (a of activeAlerts(); track a.id) {
              <li>
                <strong>{{ 'pacientes.alerts.type.' + a.tipo | translate }}:</strong> {{ a.descripcion }}
              </li>
            }
          </ul>
        </section>
      }

      <p class="min-h-6 text-sm text-red-700" role="alert" aria-live="assertive">{{ actionError() }}</p>

      <dl class="mt-3 grid gap-x-6 gap-y-2 md:grid-cols-2">
        @for (row of rows(); track row.key) {
          <div>
            <dt class="text-sm font-semibold">{{ 'pacientes.fields.' + row.key | translate }}</dt>
            <dd>{{ row.value }}</dd>
          </div>
        }
        @if (p.nacimiento) {
          <div>
            <dt class="text-sm font-semibold">{{ 'pacientes.fields.nacimiento' | translate }}</dt>
            <dd>{{ p.nacimiento | fvDay }}</dd>
          </div>
        }
      </dl>

      @if (canWrite) {
        <section class="mt-4 flex flex-wrap items-center gap-2" [attr.aria-label]="'pacientes.detail.actions' | translate">
          <a routerLink="editar" class="inline-flex min-h-11 items-center rounded-xl border border-fv-line px-4 font-semibold">
            {{ 'pacientes.detail.edit' | translate }}
          </a>
          @if (p.estado === 'ACTIVO') {
            <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="change('TRASLADADO')">
              {{ 'pacientes.detail.markTransferred' | translate }}
            </button>
            @if (confirmingDeceased()) {
              <button type="button" class="min-h-11 rounded-xl bg-red-700 px-4 font-semibold text-white" (click)="change('FALLECIDO')">
                {{ 'pacientes.detail.confirmDeceased' | translate }}
              </button>
              <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="confirmingDeceased.set(false)">
                {{ 'pacientes.detail.cancel' | translate }}
              </button>
            } @else {
              <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="confirmingDeceased.set(true)">
                {{ 'pacientes.detail.markDeceased' | translate }}
              </button>
            }
          }
          @if (p.estado === 'TRASLADADO') {
            <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="change('ACTIVO')">
              {{ 'pacientes.detail.reactivate' | translate }}
            </button>
          }
          <label class="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-fv-line px-4 font-semibold">
            {{ 'pacientes.detail.uploadPhoto' | translate }}
            <input type="file" class="sr-only" accept="image/jpeg,image/png,image/webp" (change)="photoChosen($event)" />
          </label>
        </section>
      }

      @if (!guardianView()) {
        <section class="mt-6">
          <h2 class="font-display text-xl font-bold">{{ 'pacientes.alerts.title' | translate }}</h2>
          @if (p.alertas.length === 0) {
            <p>{{ 'pacientes.alerts.none' | translate }}</p>
          }
          <ul class="mt-2 flex flex-col gap-2">
            @for (a of p.alertas; track a.id) {
              <li class="flex flex-wrap items-center gap-2 rounded-xl border border-fv-line bg-fv-card px-3 py-2" [class.italic]="!a.activa">
                <span>
                  <strong>{{ 'pacientes.alerts.type.' + a.tipo | translate }}:</strong> {{ a.descripcion }}
                  @if (!a.activa) {
                    ({{ 'pacientes.alerts.off' | translate }})
                  }
                </span>
                @if (canManageAlerts && a.activa) {
                  <button type="button" class="ml-auto min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="switchOff(a)">
                    {{ 'pacientes.alerts.switchOff' | translate }}
                  </button>
                }
              </li>
            }
          </ul>

          @if (canManageAlerts) {
            <form [formGroup]="alertForm" (ngSubmit)="addAlert()" class="mt-3 grid gap-3 md:grid-cols-[12rem_1fr_auto]" novalidate>
              <label class="flex flex-col gap-1">
                <span class="text-sm font-semibold">{{ 'pacientes.alerts.typeLabel' | translate }}</span>
                <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="tipo">
                  @for (t of alertTypes; track t) {
                    <option [value]="t">{{ 'pacientes.alerts.type.' + t | translate }}</option>
                  }
                </select>
              </label>
              <label class="flex flex-col gap-1">
                <span class="text-sm font-semibold">{{ 'pacientes.alerts.description' | translate }}</span>
                <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="text" maxlength="500" formControlName="descripcion" />
              </label>
              <button type="submit" class="min-h-11 self-end rounded-xl bg-fv-teal px-4 font-semibold text-white">
                {{ 'pacientes.alerts.add' | translate }}
              </button>
            </form>
          }
        </section>

        <section class="mt-6">
          <h2 class="font-display text-xl font-bold">{{ 'pacientes.guardians.title' | translate }}</h2>
          @if (guardians().length === 0) {
            <p>{{ 'pacientes.guardians.none' | translate }}</p>
          }
          <ul>
            @for (g of guardians(); track g.id) {
              <li>
                {{ g.apoderado }} · {{ 'pacientes.guardians.type.' + g.tipo | translate }}
                @if (!g.vigente) {
                  ({{ 'pacientes.guardians.ended' | translate }})
                }
              </li>
            }
          </ul>
        </section>
      }
    }

    @if (mine(); as m) {
      <h1 class="mt-2 font-display text-3xl font-bold">{{ m.nombre }}</h1>
      <p>{{ m.clinica }} · {{ 'pacientes.estado.' + m.estado | translate }}</p>
      @if (m.nacimiento) {
        <p>{{ 'pacientes.fields.nacimiento' | translate }}: {{ m.nacimiento | fvDay }}</p>
      }
    }
  `,
})
export class PacienteDetailComponent {
  private readonly service = inject(PacientesService);
  private readonly translate = inject(TranslateService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  private readonly clinic = inject(ClinicService);

  protected readonly guardianView = signal(!this.clinic.hasAnyRole(STAFF));
  protected readonly canWrite = this.clinic.hasAnyRole(MAY_WRITE);
  protected readonly canManageAlerts = this.clinic.hasAnyRole(CLINICAL);
  protected readonly alertTypes: readonly TipoAlerta[] = TIPOS_ALERTA;
  protected readonly state = signal<LoadState>('loading');
  protected readonly patient = signal<Paciente | null>(null);
  protected readonly mine = signal<PacientePropio | null>(null);
  protected readonly guardians = signal<Vinculo[]>([]);
  protected readonly photoUrl = signal<string | null>(null);
  protected readonly actionError = signal('');
  protected readonly confirmingDeceased = signal(false);
  private readonly speciesName = signal('');
  private readonly breedName = signal('');

  protected readonly alertForm = inject(FormBuilder).nonNullable.group({
    tipo: 'ALERGIA' as TipoAlerta,
    descripcion: ['', [Validators.required, Validators.maxLength(500)]],
  });

  protected readonly activeAlerts = computed<Alerta[]>(() => (this.patient()?.alertas ?? []).filter((a) => a.activa));
  protected readonly age = computed(() => ageText(this.translate, this.patient()?.edad));
  protected readonly rows = computed(() => {
    const p = this.patient();
    if (!p) return [];
    const t = (key: string): string => this.translate.instant(key);
    const entries: { key: string; value: string | undefined }[] = [
      { key: 'especie', value: this.speciesName() },
      { key: 'raza', value: this.breedName() },
      { key: 'sexo', value: p.sexo ? t(`pacientes.sexo.${p.sexo}`) : undefined },
      { key: 'color', value: p.color },
      { key: 'peso', value: p.pesoKg == null ? undefined : `${p.pesoKg} kg` },
      { key: 'esterilizado', value: p.esterilizado ? t(`pacientes.esterilizado.${p.esterilizado}`) : undefined },
      { key: 'chip', value: p.chip },
      { key: 'apoderado', value: p.apoderadoPrincipal?.nombre },
    ];
    return entries.filter((e): e is { key: string; value: string } => !!e.value);
  });

  constructor() {
    void this.load();
  }

  protected async change(estado: EstadoPaciente): Promise<void> {
    await this.act(async (p) => {
      this.patient.set(await this.service.update(p.id, p.version, { estado }));
      this.confirmingDeceased.set(false);
    });
  }

  protected async addAlert(): Promise<void> {
    if (this.alertForm.invalid) {
      this.alertForm.markAllAsTouched();
      this.actionError.set(this.translate.instant('pacientes.alerts.required'));
      return;
    }
    const { tipo, descripcion } = this.alertForm.getRawValue();
    await this.act(async (p) => {
      const created = await this.service.addAlert(p.id, tipo, descripcion.trim());
      this.patient.set({ ...p, alertas: [...p.alertas, created] });
      this.alertForm.controls.descripcion.reset('');
    });
  }

  protected async switchOff(alert: Alerta): Promise<void> {
    await this.act(async (p) => {
      const changed = await this.service.switchOffAlert(p.id, alert);
      this.patient.set({ ...p, alertas: p.alertas.map((a) => (a.id === changed.id ? changed : a)) });
    });
  }

  protected async photoChosen(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      this.actionError.set(this.translate.instant('pacientes.detail.photoType'));
      return;
    }
    await this.act(async (p) => {
      await this.service.uploadPhoto(p.id, file);
      this.patient.set({ ...p, tieneFoto: true });
      await this.loadPhoto();
    });
  }

  private async act(action: (p: Paciente) => Promise<void>): Promise<void> {
    const p = this.patient();
    if (!p) return;
    this.actionError.set('');
    try {
      await action(p);
    } catch (error) {
      // 403, 412, 429 and 5xx are already explained by the interceptor; a refused change says why in the API's own words
      this.actionError.set(problemDetail(error) ?? this.translate.instant('pacientes.detail.actionFailed'));
    }
  }

  private async load(): Promise<void> {
    try {
      if (this.guardianView()) {
        this.mine.set(await this.service.myPatient(this.id));
      } else {
        const p = await this.service.get(this.id);
        this.patient.set(p);
        await Promise.all([this.loadGuardians(), this.loadNames(p), this.loadPhoto()]);
      }
      this.state.set('ready');
    } catch (error) {
      this.state.set((error as { status?: number }).status === 404 ? 'notFound' : 'error');
    }
  }

  private async loadGuardians(): Promise<void> {
    this.guardians.set(await this.service.guardians(this.id).catch(() => []));
  }

  private async loadNames(p: Paciente): Promise<void> {
    const [species, breeds] = await Promise.all([
      this.service.species().catch(() => []),
      p.razaId ? this.service.breeds(p.especieId).catch(() => []) : Promise.resolve([]),
    ]);
    this.speciesName.set(species.find((s) => s.id === p.especieId)?.nombre ?? '');
    this.breedName.set(breeds.find((b) => b.id === p.razaId)?.nombre ?? '');
  }

  private async loadPhoto(): Promise<void> {
    if (!this.patient()?.tieneFoto) return;
    this.photoUrl.set((await this.service.photo(this.id).catch(() => null))?.url ?? null);
  }
}

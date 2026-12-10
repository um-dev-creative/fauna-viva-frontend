import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ClinicService } from '../../core/clinic/clinic.service';
import { ESTADOS, EstadoPaciente, Paciente, PacientePropio } from './models/paciente.model';
import { ageText } from './paciente-util';
import { PacientesService } from './pacientes.service';
import { MAY_WRITE, STAFF } from './permisos';

type LoadState = 'loading' | 'ready' | 'error';

/**
 * The patients. Clinic staff search the ones of the clinic (by name, chip or guardian, and by state); a guardian sees their own
 * patients in every clinic. The API decides what each person may read; the screen only chooses the view that fits the role.
 */
@Component({
  selector: 'app-paciente-list',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center gap-3">
      <h1 class="font-display text-3xl font-bold">{{ 'pacientes.title' | translate }}</h1>
      @if (canRegister) {
        <a routerLink="nuevo" class="ml-auto inline-flex min-h-11 items-center rounded-xl bg-fv-teal px-4 font-semibold text-white">
          {{ 'pacientes.register' | translate }}
        </a>
      }
    </div>

    @if (!guardianView) {
      <form [formGroup]="filter" (ngSubmit)="search()" class="mt-4 grid gap-3 md:grid-cols-5" role="search">
        @for (field of ['q', 'chip', 'apoderado']; track field) {
          <label class="flex flex-col gap-1">
            <span class="text-sm font-semibold">{{ 'pacientes.search.' + field | translate }}</span>
            <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="search" [formControlName]="field" />
          </label>
        }
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.search.estado' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="estado">
            <option value="">{{ 'pacientes.search.anyState' | translate }}</option>
            @for (e of states; track e) {
              <option [value]="e">{{ 'pacientes.estado.' + e | translate }}</option>
            }
          </select>
        </label>
        <div class="flex items-end gap-2">
          <button type="submit" class="min-h-11 rounded-xl bg-fv-teal px-4 font-semibold text-white">
            {{ 'pacientes.search.submit' | translate }}
          </button>
          <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="clear()">
            {{ 'pacientes.search.clear' | translate }}
          </button>
        </div>
      </form>
    }

    <p class="mt-4" role="status" aria-live="polite">
      @switch (state()) {
        @case ('loading') {
          {{ 'pacientes.loading' | translate }}
        }
        @case ('error') {
          <span class="text-red-700" role="alert">{{ 'pacientes.loadError' | translate }}</span>
        }
        @default {
          @if (guardianView ? mine().length === 0 : items().length === 0) {
            {{ (guardianView ? 'pacientes.mine.empty' : 'pacientes.empty') | translate }}
          }
        }
      }
    </p>

    @if (state() === 'ready' && !guardianView && items().length > 0) {
      <div class="mt-2 overflow-x-auto">
        <table class="w-full text-left">
          <caption class="sr-only">{{ 'pacientes.title' | translate }}</caption>
          <thead>
            <tr class="border-b border-fv-line text-sm">
              @for (c of ['nombre', 'especie', 'estado', 'edad', 'apoderado', 'alertas']; track c) {
                <th scope="col" class="py-2 pr-3">{{ 'pacientes.columns.' + c | translate }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (p of items(); track p.id) {
              <tr class="border-b border-fv-line">
                <th scope="row" class="py-2 pr-3 font-semibold">
                  <a class="inline-flex min-h-11 items-center underline" [routerLink]="[p.id]">{{ p.nombre }}</a>
                </th>
                <td class="pr-3">{{ speciesName(p.especieId) }}</td>
                <td class="pr-3">{{ 'pacientes.estado.' + p.estado | translate }}</td>
                <td class="pr-3">{{ age(p) }}</td>
                <td class="pr-3">{{ p.apoderadoPrincipal?.nombre }}</td>
                <td class="pr-3">
                  @if (activeAlerts(p) > 0) {
                    <span class="rounded-full bg-amber-100 px-2 py-1 text-sm font-semibold text-amber-900">
                      {{ 'pacientes.alertCount' | translate: { n: activeAlerts(p) } }}
                    </span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }

    @if (state() === 'ready' && guardianView && mine().length > 0) {
      <ul class="mt-2 grid gap-3 md:grid-cols-2">
        @for (p of mine(); track p.id) {
          <li class="rounded-xl border border-fv-line bg-fv-card p-4">
            <a class="inline-flex min-h-11 items-center text-lg font-bold underline" [routerLink]="[p.id]">{{ p.nombre }}</a>
            <p class="text-sm">{{ p.clinica }} · {{ 'pacientes.estado.' + p.estado | translate }}</p>
          </li>
        }
      </ul>
    }
  `,
})
export class PacienteListComponent {
  private readonly service = inject(PacientesService);
  private readonly translate = inject(TranslateService);
  protected readonly guardianView = !inject(ClinicService).hasAnyRole(STAFF);
  protected readonly canRegister = inject(ClinicService).hasAnyRole(MAY_WRITE);
  protected readonly states: readonly EstadoPaciente[] = ESTADOS;
  protected readonly filter = inject(FormBuilder).nonNullable.group({
    q: '',
    chip: '',
    apoderado: '',
    estado: '' as EstadoPaciente | '',
  });
  protected readonly state = signal<LoadState>('loading');
  protected readonly items = signal<Paciente[]>([]);
  protected readonly mine = signal<PacientePropio[]>([]);
  private readonly species = signal<Map<string, string>>(new Map());

  constructor() {
    void this.load();
  }

  protected search(): Promise<void> {
    return this.load();
  }

  protected clear(): Promise<void> {
    this.filter.reset();
    return this.load();
  }

  protected speciesName(id: string): string {
    return this.species().get(id) ?? '';
  }

  protected age(p: Paciente): string {
    return ageText(this.translate, p.edad);
  }

  protected activeAlerts(p: Paciente): number {
    return p.alertas.filter((a) => a.activa).length;
  }

  private async load(): Promise<void> {
    this.state.set('loading');
    try {
      if (this.guardianView) {
        this.mine.set(await this.service.mine());
      } else {
        const [patients, species] = await Promise.all([this.service.search(this.filter.getRawValue()), this.service.species()]);
        this.species.set(new Map(species.map((s) => [s.id, s.nombre])));
        this.items.set(patients);
      }
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }
}

import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  ApoderadoResumen,
  CambiarPaciente,
  Duplicado,
  ESTERILIZACIONES,
  Especie,
  Esterilizacion,
  ItemCatalogo,
  Paciente,
  RegistrarPaciente,
  SEXOS,
  Sexo,
} from './models/paciente.model';
import { CHIP_PATTERN, cleanChip, duplicatesOf, problemDetail } from './paciente-util';
import { PacientesService } from './pacientes.service';

type LoadState = 'loading' | 'ready' | 'error';

const chipValidator = (control: AbstractControl<string>): ValidationErrors | null => {
  const chip = cleanChip(control.value);
  return chip === '' || CHIP_PATTERN.test(chip) ? null : { chip: true };
};

/** The age is known by the birth date or, failing that, by an estimate in months: one of the two, never both. */
const ageValidator = (group: AbstractControl): ValidationErrors | null => {
  const { nacimiento, edadMeses } = group.getRawValue() as { nacimiento: string; edadMeses: number | null };
  return nacimiento !== '' && edadMeses !== null ? { ageBoth: true } : null;
};

const nullIfBlank = (text: string): string | null => (text.trim() === '' ? null : text.trim());

/**
 * Register a patient, or correct one (`:id/editar`). The species and the guardian are chosen once: they cannot change
 * afterwards. If the patient looks like one that already exists the API refuses with the candidates; the staff reviews them
 * and confirms (`confirmarDuplicado`) only when it really is another animal.
 */
@Component({
  selector: 'app-paciente-form',
  imports: [ReactiveFormsModule, RouterLink, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink=".." class="inline-flex min-h-11 items-center underline">{{ 'pacientes.detail.back' | translate }}</a>
    <h1 class="font-display text-3xl font-bold">
      {{ (editing ? 'pacientes.form.titleEdit' : 'pacientes.form.titleNew') | translate }}
    </h1>

    @if (state() === 'loading') {
      <p role="status">{{ 'pacientes.loading' | translate }}</p>
    } @else if (state() === 'error') {
      <p class="text-red-700" role="alert">{{ 'pacientes.loadError' | translate }}</p>
    } @else {
      <form [formGroup]="form" (ngSubmit)="submit()" class="mt-4 grid gap-4 md:grid-cols-2" novalidate>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.nombre' | translate }} *</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="text" maxlength="200" formControlName="nombre" />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.especie' | translate }} *</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="especieId" (change)="speciesChanged()">
            <option value="">{{ 'pacientes.form.choose' | translate }}</option>
            @for (s of species(); track s.id) {
              <option [value]="s.id">{{ s.nombre }}</option>
            }
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.raza' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="razaId">
            <option value="">{{ 'pacientes.form.unknown' | translate }}</option>
            @for (b of breeds(); track b.id) {
              <option [value]="b.id">{{ b.nombre }}</option>
            }
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.sexo' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="sexo">
            <option value="">{{ 'pacientes.form.unknown' | translate }}</option>
            @for (s of sexes; track s) {
              <option [value]="s">{{ 'pacientes.sexo.' + s | translate }}</option>
            }
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.nacimiento' | translate }}</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="date" [max]="today" formControlName="nacimiento" />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.edadMeses' | translate }}</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="number" min="0" max="600" formControlName="edadMeses" />
          <span class="text-sm">{{ 'pacientes.form.ageHelp' | translate }}</span>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.color' | translate }}</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="text" maxlength="100" formControlName="color" />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.pesoKg' | translate }}</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="number" min="0" step="0.01" formControlName="pesoKg" />
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.esterilizado' | translate }}</span>
          <select class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-2" formControlName="esterilizado">
            <option value="">{{ 'pacientes.form.unknown' | translate }}</option>
            @for (e of sterilizations; track e) {
              <option [value]="e">{{ 'pacientes.esterilizado.' + e | translate }}</option>
            }
          </select>
        </label>

        <label class="flex flex-col gap-1">
          <span class="text-sm font-semibold">{{ 'pacientes.fields.chip' | translate }}</span>
          <input class="min-h-11 rounded-xl border border-fv-line bg-fv-card px-3" type="text" maxlength="40" formControlName="chip" />
          <span class="text-sm">{{ 'pacientes.form.chipHelp' | translate }}</span>
        </label>

        @if (!editing) {
          <fieldset class="flex flex-col gap-2 md:col-span-2">
            <legend class="text-sm font-semibold">{{ 'pacientes.fields.apoderado' | translate }} *</legend>
            @if (guardian(); as g) {
              <p>
                <strong>{{ g.nombre }}</strong> ({{ g.cedula }})
                <button type="button" class="ml-2 min-h-11 rounded-xl border border-fv-line px-3 font-semibold" (click)="guardian.set(null)">
                  {{ 'pacientes.form.changeGuardian' | translate }}
                </button>
              </p>
            } @else {
              <div class="flex gap-2">
                <input
                  class="min-h-11 flex-1 rounded-xl border border-fv-line bg-fv-card px-3"
                  type="search"
                  [formControl]="guardianQuery"
                  [attr.aria-label]="'pacientes.form.guardianSearch' | translate"
                  [placeholder]="'pacientes.form.guardianSearch' | translate"
                  (keydown.enter)="$event.preventDefault(); searchGuardians()"
                />
                <button type="button" class="min-h-11 rounded-xl border border-fv-line px-4 font-semibold" (click)="searchGuardians()">
                  {{ 'pacientes.search.submit' | translate }}
                </button>
              </div>
              @if (guardianSearched() && guardianResults().length === 0) {
                <p role="status">{{ 'pacientes.form.guardianNone' | translate }}</p>
              }
              <ul>
                @for (g of guardianResults(); track g.id) {
                  <li>
                    <button type="button" class="min-h-11 text-left underline" (click)="guardian.set(g)">
                      {{ g.nombre }} ({{ g.cedula }})
                    </button>
                  </li>
                }
              </ul>
            }
          </fieldset>
        }

        <p class="min-h-6 text-sm text-red-700 md:col-span-2" role="alert" aria-live="assertive">{{ error() }}</p>

        @if (duplicates().length > 0) {
          <section class="rounded-xl border border-amber-400 bg-amber-50 p-3 md:col-span-2" [attr.aria-label]="'pacientes.duplicates.title' | translate">
            <h2 class="font-bold">{{ 'pacientes.duplicates.title' | translate }}</h2>
            <p>{{ 'pacientes.duplicates.text' | translate }}</p>
            <ul>
              @for (d of duplicates(); track d.id) {
                <li>
                  <a class="inline-flex min-h-11 items-center underline" [routerLink]="['..', d.id]">{{ d.nombre }}</a>
                  ({{ 'pacientes.estado.' + d.estado | translate }})
                </li>
              }
            </ul>
            <button type="button" class="mt-2 min-h-11 rounded-xl bg-amber-700 px-4 font-semibold text-white" [disabled]="busy()" (click)="confirmDuplicate()">
              {{ 'pacientes.duplicates.confirm' | translate }}
            </button>
          </section>
        }

        <div class="md:col-span-2">
          <button type="submit" class="min-h-11 rounded-xl bg-fv-teal px-6 font-semibold text-white disabled:opacity-60" [disabled]="busy()">
            {{ (editing ? 'pacientes.form.save' : 'pacientes.form.submit') | translate }}
          </button>
        </div>
      </form>
    }
  `,
})
export class PacienteFormComponent {
  private readonly service = inject(PacientesService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly id = this.route.snapshot.paramMap.get('id');
  private original: Paciente | null = null;

  protected readonly editing = this.id !== null;
  protected readonly sexes = SEXOS;
  protected readonly sterilizations = ESTERILIZACIONES;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly state = signal<LoadState>('loading');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly duplicates = signal<Duplicado[]>([]);
  protected readonly species = signal<Especie[]>([]);
  protected readonly breeds = signal<ItemCatalogo[]>([]);
  protected readonly guardian = signal<ApoderadoResumen | null>(null);
  protected readonly guardianResults = signal<ApoderadoResumen[]>([]);
  protected readonly guardianSearched = signal(false);
  protected readonly guardianQuery = inject(FormBuilder).nonNullable.control('');

  protected readonly form = inject(FormBuilder).nonNullable.group(
    {
      nombre: ['', [Validators.required, Validators.maxLength(200)]],
      especieId: ['', [Validators.required]],
      razaId: '',
      sexo: '' as Sexo | '',
      nacimiento: '',
      // a number input answers `null` when it is empty
      edadMeses: null as number | null,
      color: ['', [Validators.maxLength(100)]],
      pesoKg: null as number | null,
      esterilizado: '' as Esterilizacion | '',
      chip: ['', [chipValidator]],
    },
    { validators: [ageValidator] },
  );

  constructor() {
    void this.load();
  }

  protected async speciesChanged(): Promise<void> {
    this.form.controls.razaId.setValue('');
    await this.loadBreeds(this.form.controls.especieId.value);
  }

  protected async searchGuardians(): Promise<void> {
    const text = this.guardianQuery.value.trim();
    if (text === '') return;
    this.guardianResults.set(await this.service.searchGuardians(text).catch(() => []));
    this.guardianSearched.set(true);
  }

  protected submit(): Promise<void> {
    return this.save(false);
  }

  protected confirmDuplicate(): Promise<void> {
    return this.save(true);
  }

  private async save(confirmDuplicate: boolean): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    if (this.form.invalid || (!this.editing && !this.guardian())) {
      this.form.markAllAsTouched();
      this.error.set(this.translate.instant(this.reasonInvalid()));
      return;
    }
    this.busy.set(true);
    try {
      const saved = this.editing
        ? await this.service.update(this.id!, this.original!.version, this.changes(confirmDuplicate))
        : await this.service.register(this.newPatient(confirmDuplicate));
      await this.router.navigate(['/pacientes', saved.id]);
    } catch (error) {
      const candidates = duplicatesOf(error);
      this.duplicates.set(candidates ?? []);
      this.error.set(problemDetail(error) ?? this.translate.instant('pacientes.form.errors.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  private reasonInvalid(): string {
    const { nombre, especieId, chip } = this.form.controls;
    if (nombre.invalid || especieId.invalid) return 'pacientes.form.errors.required';
    if (chip.invalid) return 'pacientes.form.errors.chip';
    if (this.form.hasError('ageBoth')) return 'pacientes.form.errors.ageBoth';
    return 'pacientes.form.errors.guardian';
  }

  private values() {
    const v = this.form.getRawValue();
    return {
      razaId: v.razaId || null,
      sexo: v.sexo || null,
      nacimiento: v.nacimiento || null,
      edadEstimadaMeses: v.edadMeses,
      color: nullIfBlank(v.color),
      pesoKg: v.pesoKg,
      esterilizado: v.esterilizado || null,
      chip: nullIfBlank(cleanChip(v.chip)),
    };
  }

  private newPatient(confirmarDuplicado: boolean): RegistrarPaciente {
    const v = this.form.getRawValue();
    return {
      nombre: v.nombre.trim(),
      especieId: v.especieId,
      apoderadoId: this.guardian()!.id,
      ...this.values(),
      confirmarDuplicado,
    };
  }

  private changes(confirmarDuplicado: boolean): CambiarPaciente {
    return { nombre: this.form.getRawValue().nombre.trim(), ...this.values(), confirmarDuplicado };
  }

  private async load(): Promise<void> {
    try {
      this.species.set((await this.service.species()).filter((s) => s.activa));
      if (this.editing) {
        const p = await this.service.get(this.id!);
        this.original = p;
        await this.loadBreeds(p.especieId);
        this.form.patchValue({
          nombre: p.nombre,
          especieId: p.especieId,
          razaId: p.razaId ?? '',
          sexo: p.sexo ?? '',
          nacimiento: p.nacimiento ?? '',
          edadMeses: p.nacimiento || !p.edad ? null : p.edad.meses,
          color: p.color ?? '',
          pesoKg: p.pesoKg ?? null,
          esterilizado: p.esterilizado ?? '',
          chip: p.chip ?? '',
        });
        this.form.controls.especieId.disable();
      }
      this.state.set('ready');
    } catch {
      this.state.set('error');
    }
  }

  private async loadBreeds(especieId: string): Promise<void> {
    this.breeds.set(especieId === '' ? [] : (await this.service.breeds(especieId).catch(() => [])).filter((b) => b.activo));
  }
}

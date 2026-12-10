import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import * as axe from 'axe-core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { Paciente } from './models/paciente.model';
import { PacienteFormComponent } from './paciente-form.component';
import { PacientesService } from './pacientes.service';

const LUNA: Paciente = {
  id: 'p1', nombre: 'Luna', especieId: 's1', razaId: 'b1', sexo: 'HEMBRA', nacimiento: '2024-03-05', color: 'Negro', pesoKg: 12.5,
  chip: '985112345678', esterilizado: 'SI', tieneFoto: false, estado: 'ACTIVO', version: 4, alertas: [],
};

describe('PacienteFormComponent', () => {
  let service: jasmine.SpyObj<PacientesService>;
  let navigate: jasmine.Spy;

  const setup = async (id: string | null = null) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: PacientesService, useValue: service },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(PacienteFormComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const type = (name: string, value: string) => {
      const input = el.querySelector<HTMLInputElement | HTMLSelectElement>(`[formcontrolname=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    };
    const submit = async () => {
      el.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement | undefined;
    const chooseGuardian = async () => {
      const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
      search.value = 'Ana';
      search.dispatchEvent(new Event('input'));
      button('Buscar')!.click();
      await settle();
      button('Ana Pérez')!.click();
      await settle();
    };
    return { fixture, el, settle, type, submit, button, chooseGuardian };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<PacientesService>('PacientesService', ['species', 'breeds', 'searchGuardians', 'register', 'update', 'get']);
    service.species.and.resolveTo([
      { id: 's1', nombre: 'Canino', categoria: 'COMPANIA', activa: true },
      { id: 's2', nombre: 'Retirada', categoria: 'EXOTICA', activa: false },
    ]);
    service.breeds.and.resolveTo([
      { id: 'b1', nombre: 'Mestizo', especieId: 's1', activo: true },
      { id: 'b2', nombre: 'Antigua', especieId: 's1', activo: false },
    ]);
    service.searchGuardians.and.resolveTo([{ id: 'g1', nombre: 'Ana Pérez', cedula: 'V-12345678' }]);
    service.register.and.resolveTo({ ...LUNA });
    service.update.and.resolveTo({ ...LUNA, version: 5 });
    service.get.and.resolveTo(LUNA);
  });

  it('offers only active species and, once one is chosen, the active breeds of that species', async () => {
    const { el, type, settle } = await setup();
    expect(el.textContent).toContain('Canino');
    expect(el.textContent).not.toContain('Retirada');

    type('especieId', 's1');
    await settle();

    expect(service.breeds).toHaveBeenCalledWith('s1');
    expect(el.textContent).toContain('Mestizo');
    expect(el.textContent).not.toContain('Antigua');
  });

  it('clears the breed and offers none when the species goes back to empty', async () => {
    const { el, type, settle } = await setup();
    type('especieId', 's1');
    await settle();
    type('especieId', '');
    await settle();

    expect(el.textContent).not.toContain('Mestizo');
  });

  it('registers the patient with the chosen guardian, a clean chip and the numbers as numbers, then opens its file', async () => {
    const { type, submit, chooseGuardian, settle } = await setup();
    type('nombre', '  Luna ');
    type('especieId', 's1');
    await settle();
    type('razaId', 'b1');
    type('sexo', 'HEMBRA');
    type('edadMeses', '18');
    type('color', ' Negro ');
    type('pesoKg', '12.5');
    type('esterilizado', 'SI');
    type('chip', '985 112-345 678');
    await chooseGuardian();

    await submit();

    expect(service.register).toHaveBeenCalledOnceWith({
      nombre: 'Luna', especieId: 's1', apoderadoId: 'g1', razaId: 'b1', sexo: 'HEMBRA', nacimiento: null, edadEstimadaMeses: 18,
      color: 'Negro', pesoKg: 12.5, esterilizado: 'SI', chip: '985112345678', confirmarDuplicado: false,
    });
    expect(navigate).toHaveBeenCalledWith(['/pacientes', 'p1']);
  });

  it('sends nulls for what was left empty', async () => {
    const { type, submit, chooseGuardian, settle } = await setup();
    type('nombre', 'Luna');
    type('especieId', 's1');
    await settle();
    await chooseGuardian();

    await submit();

    expect(service.register).toHaveBeenCalledOnceWith({
      nombre: 'Luna', especieId: 's1', apoderadoId: 'g1', razaId: null, sexo: null, nacimiento: null, edadEstimadaMeses: null,
      color: null, pesoKg: null, esterilizado: null, chip: null, confirmarDuplicado: false,
    });
  });

  it('asks for the name and the species before anything is sent', async () => {
    const { el, submit } = await setup();

    await submit();

    expect(service.register).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Escribe el nombre y elige la especie');
  });

  it('asks for a valid chip, one age, and a guardian, in that order of importance', async () => {
    const { el, type, submit, chooseGuardian, settle } = await setup();
    type('nombre', 'Luna');
    type('especieId', 's1');
    await settle();

    type('chip', '123');
    await submit();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('9 a 15');

    type('chip', '');
    type('nacimiento', '2024-03-05');
    type('edadMeses', '18');
    await submit();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('no las dos');

    type('edadMeses', '');
    await submit();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Elige el apoderado');
    expect(service.register).not.toHaveBeenCalled();

    await chooseGuardian();
    await submit();
    expect(service.register).toHaveBeenCalled();
  });

  it('searches guardians only with text, says when there are none, and lets the staff change the choice', async () => {
    const { el, button, settle, chooseGuardian } = await setup();

    button('Buscar')!.click();
    await settle();
    expect(service.searchGuardians).not.toHaveBeenCalled();

    service.searchGuardians.and.resolveTo([]);
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    button('Buscar')!.click();
    await settle();
    expect(el.textContent).toContain('No hay apoderados con ese dato');

    service.searchGuardians.and.resolveTo([{ id: 'g1', nombre: 'Ana Pérez', cedula: 'V-12345678' }]);
    await chooseGuardian();
    expect(el.textContent).toContain('V-12345678');
    button('Cambiar')!.click();
    await settle();
    expect(el.querySelector('input[type=search]')).not.toBeNull();
  });

  it('treats a failed guardian search as no results', async () => {
    service.searchGuardians.and.rejectWith(new Error('x'));
    const { el, button, settle } = await setup();
    const search = el.querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'Ana';
    search.dispatchEvent(new Event('input'));

    button('Buscar')!.click();
    await settle();

    expect(el.textContent).toContain('No hay apoderados con ese dato');
  });

  it('shows the candidates of a possible duplicate and registers anyway only after confirming', async () => {
    service.register.and.rejectWith(
      new HttpErrorResponse({
        status: 409,
        error: { detail: 'Ya existe un paciente que podría ser el mismo', duplicados: [{ id: 'x1', nombre: 'Luna', estado: 'ACTIVO' }] },
      }),
    );
    const { el, type, submit, chooseGuardian, button, settle } = await setup();
    type('nombre', 'Luna');
    type('especieId', 's1');
    await settle();
    await chooseGuardian();

    await submit();

    expect(el.querySelector('section[aria-label="Puede que ya exista"]')!.textContent).toContain('Luna');
    expect(el.querySelector('[role=alert]')!.textContent).toContain('podría ser el mismo');
    expect(navigate).not.toHaveBeenCalled();

    service.register.and.resolveTo(LUNA);
    button('Es otro animal')!.click();
    await settle();

    expect(service.register.calls.mostRecent().args[0].confirmarDuplicado).toBeTrue();
    expect(navigate).toHaveBeenCalledWith(['/pacientes', 'p1']);
  });

  it('falls back to a generic message when the refusal has no text, and ignores a second click while saving', async () => {
    let fail!: (e: unknown) => void;
    service.register.and.returnValue(new Promise((_, reject) => (fail = reject)));
    const { el, type, submit, chooseGuardian, settle } = await setup();
    type('nombre', 'Luna');
    type('especieId', 's1');
    await settle();
    await chooseGuardian();

    const first = submit();
    await submit();
    expect(service.register).toHaveBeenCalledTimes(1);
    fail(new HttpErrorResponse({ status: 500 }));
    await first;
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No se pudo guardar');
  });

  it('says the form cannot load when the species cannot be read', async () => {
    service.species.and.rejectWith(new Error('x'));
    const { el } = await setup();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
    expect(el.querySelector('form')).toBeNull();
  });


  it('has no accessibility violations (axe)', async () => {
    const { el, settle } = await setup();
    document.body.appendChild(el);
    await settle();

    const result = await axe.run(el, { rules: { region: { enabled: false } } });
    el.remove();

    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });

  describe('correcting a patient', () => {
    it('loads the data, locks the species, has no guardian field, and saves with the version it read', async () => {
      const { el, type, submit, settle } = await setup('p1');

      expect(el.querySelector<HTMLInputElement>('input[formcontrolname=nombre]')!.value).toBe('Luna');
      expect(el.querySelector<HTMLSelectElement>('select[formcontrolname=especieId]')!.disabled).toBeTrue();
      expect(el.querySelector('input[type=search]')).toBeNull();
      expect(el.textContent).toContain('Corregir paciente');

      type('color', 'Gris');
      await submit();
      await settle();

      expect(service.update).toHaveBeenCalledOnceWith('p1', 4, {
        nombre: 'Luna', razaId: 'b1', sexo: 'HEMBRA', nacimiento: '2024-03-05', edadEstimadaMeses: null, color: 'Gris',
        pesoKg: 12.5, esterilizado: 'SI', chip: '985112345678', confirmarDuplicado: false,
      });
      expect(navigate).toHaveBeenCalledWith(['/pacientes', 'p1']);
    });

    it('keeps the estimated age as months when there is no birth date', async () => {
      service.get.and.resolveTo({ ...LUNA, nacimiento: undefined, edad: { meses: 14, estimada: true }, razaId: undefined, pesoKg: undefined, chip: undefined });
      const { el } = await setup('p1');

      expect(el.querySelector<HTMLInputElement>('input[formcontrolname=edadMeses]')!.value).toBe('14');
      expect(el.querySelector<HTMLInputElement>('input[formcontrolname=nacimiento]')!.value).toBe('');
    });

    it('loads a patient with almost nothing recorded', async () => {
      service.get.and.resolveTo({ id: 'p1', nombre: 'Luna', especieId: 's1', tieneFoto: false, estado: 'ACTIVO', version: 1, alertas: [] });
      const { el } = await setup('p1');

      expect(el.querySelector<HTMLInputElement>('input[formcontrolname=color]')!.value).toBe('');
      expect(el.querySelector<HTMLInputElement>('input[formcontrolname=edadMeses]')!.value).toBe('');
    });

    it('says it cannot load when the patient cannot be read', async () => {
      service.get.and.rejectWith(new HttpErrorResponse({ status: 404 }));
      const { el } = await setup('p1');

      expect(el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
    });
  });
});

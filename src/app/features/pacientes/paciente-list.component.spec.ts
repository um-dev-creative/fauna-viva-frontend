import { TestBed } from '@angular/core/testing';
import * as axe from 'axe-core';
import { provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Role } from '../../core/clinic/models/clinic.model';
import { Paciente } from './models/paciente.model';
import { PacienteListComponent } from './paciente-list.component';
import { PacientesService } from './pacientes.service';

const LUNA: Paciente = {
  id: 'p1',
  nombre: 'Luna',
  especieId: 's1',
  estado: 'ACTIVO',
  tieneFoto: false,
  version: 1,
  edad: { meses: 27, estimada: false },
  alertas: [
    { id: 'a1', tipo: 'ALERGIA', descripcion: 'Penicilina', activa: true, version: 1 },
    { id: 'a2', tipo: 'OTRA', descripcion: 'Vieja', activa: false, version: 2 },
  ],
  apoderadoPrincipal: { id: 'g1', nombre: 'Ana Pérez' },
};

describe('PacienteListComponent', () => {
  let service: jasmine.SpyObj<PacientesService>;

  const setup = async (roles: Role[]) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: PacientesService, useValue: service },
        { provide: ClinicService, useValue: { hasAnyRole: (allowed: Role[]) => allowed.some((r) => roles.includes(r)) } },
      ],
    });
    const fixture = TestBed.createComponent(PacienteListComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<PacientesService>('PacientesService', ['search', 'species', 'mine']);
    service.search.and.resolveTo([LUNA]);
    service.species.and.resolveTo([{ id: 's1', nombre: 'Canino', categoria: 'COMPANIA', activa: true }]);
    service.mine.and.resolveTo([]);
  });

  it('shows the patients of the clinic with species, state, age, guardian and the active alerts', async () => {
    const { el } = await setup(['RECEPCION']);

    const row = el.querySelector('tbody tr')!;
    expect(row.textContent).toContain('Luna');
    expect(row.textContent).toContain('Canino');
    expect(row.textContent).toContain('Activo');
    expect(row.textContent).toContain('2 años y 3 meses');
    expect(row.textContent).toContain('Ana Pérez');
    expect(row.textContent).toContain('Alertas: 1');
    expect(el.querySelector('a[href$="/p1"]')).not.toBeNull();
  });

  it('lets the staff register a patient', async () => {
    const { el } = await setup(['RECEPCION']);

    expect(el.querySelector('a[href$="/nuevo"]')).not.toBeNull();
  });

  it('searches with the filters typed and clears them', async () => {
    const { fixture, el } = await setup(['VETERINARIO']);
    const searches = el.querySelectorAll<HTMLInputElement>('input[type=search]');
    const fields: Record<string, HTMLInputElement | HTMLSelectElement> = {
      q: searches[0],
      chip: searches[1],
      apoderado: searches[2],
      estado: el.querySelector('select')!,
    };
    const type = (name: string, value: string) => {
      const input = fields[name];
      input.value = value;
      input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'));
    };
    type('q', 'lun');
    type('chip', '985112345');
    type('apoderado', 'Pérez');
    type('estado', 'ACTIVO');

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(service.search).toHaveBeenCalledWith({ q: 'lun', chip: '985112345', apoderado: 'Pérez', estado: 'ACTIVO' });

    (el.querySelector('button[type=button]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(service.search).toHaveBeenCalledWith({ q: '', chip: '', apoderado: '', estado: '' });
  });

  it('says so when nothing matches', async () => {
    service.search.and.resolveTo([]);
    const { el } = await setup(['TECNICO']);

    expect(el.querySelector('[role=status]')!.textContent).toContain('No hay pacientes');
    expect(el.querySelector('table')).toBeNull();
  });

  it('says so when the list cannot be loaded', async () => {
    service.search.and.rejectWith(new Error('boom'));
    const { el } = await setup(['ADMIN_CLINICA']);

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
  });


  it('has no accessibility violations (axe)', async () => {
    const { el, fixture } = await setup(['VETERINARIO']);
    const settle = () => fixture.whenStable();
    document.body.appendChild(el);
    await settle();

    const result = await axe.run(el, { rules: { region: { enabled: false } } });
    el.remove();

    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });

  it('shows a guardian only their own patients, with the clinic, and no search or registration', async () => {
    service.mine.and.resolveTo([
      { id: 'm1', nombre: 'Rocky', especieId: 's1', estado: 'ACTIVO', tieneFoto: false, clinicaId: 'c', clinica: 'Clínica Central', vinculo: 'PRINCIPAL' },
    ]);
    const { el } = await setup(['APODERADO']);

    expect(el.textContent).toContain('Rocky');
    expect(el.textContent).toContain('Clínica Central');
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('a[href$="/nuevo"]')).toBeNull();
    expect(service.search).not.toHaveBeenCalled();
  });

  it('tells a guardian without patients that they have none yet', async () => {
    const { el } = await setup(['APODERADO']);

    expect(el.querySelector('[role=status]')!.textContent).toContain('Todavía no tienes');
  });
});

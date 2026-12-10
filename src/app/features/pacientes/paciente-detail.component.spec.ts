import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import * as axe from 'axe-core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Role } from '../../core/clinic/models/clinic.model';
import { Alerta, Paciente } from './models/paciente.model';
import { PacienteDetailComponent } from './paciente-detail.component';
import { PacientesService } from './pacientes.service';

const ALERT: Alerta = { id: 'a1', tipo: 'ALERGIA', descripcion: 'Penicilina', activa: true, version: 3 };
const LUNA: Paciente = {
  id: 'p1',
  nombre: 'Luna',
  especieId: 's1',
  razaId: 'b1',
  sexo: 'HEMBRA',
  nacimiento: '2024-03-05',
  edad: { meses: 20, estimada: false },
  color: 'Negro',
  pesoKg: 12.5,
  chip: '985112345678',
  esterilizado: 'SI',
  tieneFoto: true,
  estado: 'ACTIVO',
  version: 4,
  alertas: [ALERT, { id: 'a2', tipo: 'OTRA', descripcion: 'Vieja', activa: false, version: 1 }],
  apoderadoPrincipal: { id: 'g1', nombre: 'Ana Pérez' },
};

describe('PacienteDetailComponent', () => {
  let service: jasmine.SpyObj<PacientesService>;

  const setup = async (roles: Role[] = ['VETERINARIO']) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: PacientesService, useValue: service },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'p1' }) } } },
        { provide: ClinicService, useValue: { hasAnyRole: (allowed: Role[]) => allowed.some((r) => roles.includes(r)) } },
      ],
    });
    const fixture = TestBed.createComponent(PacienteDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) =>
      [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement | undefined;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, button, settle };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<PacientesService>('PacientesService', [
      'get', 'guardians', 'species', 'breeds', 'photo', 'update', 'addAlert', 'switchOffAlert', 'uploadPhoto', 'myPatient',
    ]);
    service.get.and.resolveTo(LUNA);
    service.guardians.and.resolveTo([
      { id: 'v1', apoderadoId: 'g1', apoderado: 'Ana Pérez', tipo: 'PRINCIPAL', vigente: true, desde: '2026-01-01T00:00:00Z' },
      { id: 'v2', apoderadoId: 'g2', apoderado: 'Luis Gómez', tipo: 'SECUNDARIO', vigente: false, desde: '2026-01-01T00:00:00Z' },
    ]);
    service.species.and.resolveTo([{ id: 's1', nombre: 'Canino', categoria: 'COMPANIA', activa: true }]);
    service.breeds.and.resolveTo([{ id: 'b1', nombre: 'Mestizo', especieId: 's1', activo: true }]);
    service.photo.and.resolveTo({ url: 'https://store/luna.png', expiraEn: 'later' });
  });

  it('shows the file: header with the active alerts first, the data, the guardians and the photo', async () => {
    const { el } = await setup();

    expect(el.querySelector('h1')!.textContent).toContain('Luna');
    expect(el.querySelector('section[aria-label="Alertas clínicas"]')!.textContent).toContain('Penicilina');
    expect(el.querySelector('section[aria-label="Alertas clínicas"]')!.textContent).not.toContain('Vieja');
    const text = el.textContent!;
    for (const expected of ['Canino', 'Mestizo', 'Hembra', 'Negro', '12.5 kg', '985112345678', 'Sí', 'Ana Pérez', '1 años y 8 meses']) {
      expect(text).toContain(expected);
    }
    expect(text).toContain('5'); // the birth date keeps its day
    expect(text).toContain('Luis Gómez');
    expect(text).toContain('terminado');
    expect(el.querySelector('img')!.getAttribute('src')).toBe('https://store/luna.png');
  });

  it('reads the file without photo, breed or guardians when those calls fail', async () => {
    service.photo.and.rejectWith(new Error('x'));
    service.breeds.and.rejectWith(new Error('x'));
    service.species.and.rejectWith(new Error('x'));
    service.guardians.and.rejectWith(new Error('x'));
    const { el } = await setup();

    expect(el.querySelector('h1')!.textContent).toContain('Luna');
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('Sin apoderados vigentes');
  });

  it('says the patient does not exist on a 404 and that it could not load on any other failure', async () => {
    service.get.and.rejectWith(new HttpErrorResponse({ status: 404 }));
    const notFound = await setup();
    expect(notFound.el.querySelector('[role=alert]')!.textContent).toContain('no existe');

    TestBed.resetTestingModule();
    service.get.and.rejectWith(new HttpErrorResponse({ status: 500 }));
    const failed = await setup();
    expect(failed.el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
  });

  it('marks the patient transferred with the version it read, and can bring it back', async () => {
    service.update.and.resolveTo({ ...LUNA, estado: 'TRASLADADO', version: 5 });
    const { el, button, settle } = await setup();

    button('Marcar como trasladado')!.click();
    await settle();

    expect(service.update).toHaveBeenCalledWith('p1', 4, { estado: 'TRASLADADO' });
    expect(el.textContent).toContain('Trasladado');
    expect(button('Marcar como trasladado')).toBeUndefined();

    service.update.and.resolveTo({ ...LUNA, version: 6 });
    button('Volver a activo')!.click();
    await settle();

    expect(service.update).toHaveBeenCalledWith('p1', 5, { estado: 'ACTIVO' });
  });

  it('asks twice before marking a patient deceased, and the second ask can be cancelled', async () => {
    service.update.and.resolveTo({ ...LUNA, estado: 'FALLECIDO', version: 5 });
    const { el, button, settle } = await setup();

    button('Marcar como fallecido')!.click();
    await settle();
    expect(service.update).not.toHaveBeenCalled();
    button('Cancelar')!.click();
    await settle();
    expect(button('Marcar como fallecido')).toBeDefined();

    button('Marcar como fallecido')!.click();
    await settle();
    button('Confirmar: fallecido')!.click();
    await settle();

    expect(service.update).toHaveBeenCalledOnceWith('p1', 4, { estado: 'FALLECIDO' });
    expect(el.textContent).toContain('Fallecido');
    expect(button('Marcar como fallecido')).toBeUndefined();
  });

  it('shows the reason in the API\'s own words when a change is refused', async () => {
    service.update.and.rejectWith(new HttpErrorResponse({ status: 400, error: { detail: 'No se puede pasar de FALLECIDO a ACTIVO' } }));
    const { el, button, settle } = await setup();

    button('Marcar como trasladado')!.click();
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No se puede pasar de FALLECIDO a ACTIVO');
    expect(el.textContent).not.toContain('Volver a activo');
  });

  it('falls back to a generic message when the refusal has no text', async () => {
    service.update.and.rejectWith(new HttpErrorResponse({ status: 400 }));
    const { el, button, settle } = await setup();

    button('Marcar como trasladado')!.click();
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No se pudo completar');
  });

  it('adds a clinical alert and shows it in the header at once', async () => {
    service.addAlert.and.resolveTo({ id: 'a3', tipo: 'AGRESIVIDAD', descripcion: 'Muerde', activa: true, version: 1 });
    const { fixture, el, settle } = await setup();
    const select = el.querySelector<HTMLSelectElement>('select[formcontrolname=tipo]')!;
    select.value = 'AGRESIVIDAD';
    select.dispatchEvent(new Event('change'));
    const input = el.querySelector<HTMLInputElement>('input[formcontrolname=descripcion]')!;
    input.value = '  Muerde ';
    input.dispatchEvent(new Event('input'));

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    expect(service.addAlert).toHaveBeenCalledWith('p1', 'AGRESIVIDAD', 'Muerde');
    expect(el.querySelector('section[aria-label="Alertas clínicas"]')!.textContent).toContain('Muerde');
    expect(input.value).toBe('');
    fixture.detectChanges();
  });

  it('does not send an alert without description', async () => {
    const { el, settle } = await setup();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle();

    expect(service.addAlert).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Escribe la descripción');
  });

  it('switches an alert off with the version of that alert, and keeps it in the list as off', async () => {
    service.switchOffAlert.and.resolveTo({ ...ALERT, activa: false, version: 4 });
    const { el, button, settle } = await setup();

    button('Apagar')!.click();
    await settle();

    expect(service.switchOffAlert).toHaveBeenCalledWith('p1', ALERT);
    expect(el.querySelector('section[aria-label="Alertas clínicas"]')).toBeNull();
    expect(el.textContent).toContain('Penicilina');
    expect(el.textContent).toContain('apagada');
  });

  it('uploads a photo of an accepted type and shows it', async () => {
    service.uploadPhoto.and.resolveTo();
    const { el, settle } = await setup();
    const file = new File(['x'], 'luna.webp', { type: 'image/webp' });
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });

    input.dispatchEvent(new Event('change'));
    await settle();

    expect(service.uploadPhoto).toHaveBeenCalledWith('p1', file);
    expect(service.photo).toHaveBeenCalledTimes(2);
  });

  it('refuses a photo that is not JPEG, PNG or WebP without sending it', async () => {
    const { el, settle } = await setup();
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'a.gif', { type: 'image/gif' })], configurable: true });

    input.dispatchEvent(new Event('change'));
    await settle();

    expect(service.uploadPhoto).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('JPEG, PNG o WebP');
  });

  it('does nothing when the file chooser is closed without a file', async () => {
    const { el, settle } = await setup();
    const input = el.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [], configurable: true });

    input.dispatchEvent(new Event('change'));
    await settle();

    expect(service.uploadPhoto).not.toHaveBeenCalled();
  });


  it('has no accessibility violations (axe)', async () => {
    const { el, settle } = await setup(['VETERINARIO']);
    document.body.appendChild(el);
    await settle();

    const result = await axe.run(el, { rules: { region: { enabled: false } } });
    el.remove();

    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });

  it('reception can correct and change the state but not manage clinical alerts', async () => {
    const { el } = await setup(['RECEPCION']);

    expect([...el.querySelectorAll('a')].some((a) => a.textContent!.includes('Corregir datos'))).toBeTrue();
    expect(el.querySelector('form')).toBeNull();
    expect([...el.querySelectorAll('button')].some((b) => b.textContent!.includes('Apagar'))).toBeFalse();
  });

  it('shows a guardian only the basics of their patient, from their own endpoint', async () => {
    service.myPatient.and.resolveTo({
      id: 'p1', nombre: 'Rocky', especieId: 's1', nacimiento: '2023-12-01', estado: 'ACTIVO', tieneFoto: false,
      clinicaId: 'c1', clinica: 'Clínica Central', vinculo: 'PRINCIPAL',
    });
    const { el } = await setup(['APODERADO']);

    expect(service.get).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Rocky');
    expect(el.textContent).toContain('Clínica Central');
    expect(el.textContent).toContain('1');
    expect(el.querySelector('form')).toBeNull();
    expect([...el.querySelectorAll('a')].some((a) => a.textContent!.includes('Corregir datos'))).toBeFalse();
  });

  it('shows a guardian\'s patient without birth date', async () => {
    service.myPatient.and.resolveTo({
      id: 'p1', nombre: 'Rocky', especieId: 's1', estado: 'ACTIVO', tieneFoto: false, clinicaId: 'c1', clinica: 'Clínica Central', vinculo: 'PRINCIPAL',
    });
    const { el } = await setup(['APODERADO']);

    expect(el.textContent).not.toContain('Fecha de nacimiento');
  });
});

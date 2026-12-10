import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import * as axe from 'axe-core';
import { Router, provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Role } from '../../core/clinic/models/clinic.model';
import { AgendaService } from './agenda.service';
import { CitaBookingComponent } from './cita-booking.component';
import { Cita } from './models/agenda.model';

const BOOKED = { id: 'new1' } as Cita;
const SLOT = { profesionalId: 'f1', sedeId: 's1', desde: '2026-10-20T15:00:00Z', hasta: '2026-10-20T15:30:00Z' };

describe('CitaBookingComponent', () => {
  let service: jasmine.SpyObj<AgendaService>;
  let navigate: jasmine.Spy;

  const setup = async (roles: Role[] = ['RECEPCION'], sites = [{ id: 's1', nombre: 'Sede Centro' }, { id: 's2', nombre: 'Sede Este' }]) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: AgendaService, useValue: service },
        {
          provide: ClinicService,
          useValue: { hasAnyRole: (allowed: Role[]) => allowed.some((r) => roles.includes(r)), active: () => ({ id: 'c1', nombre: 'Clínica', roles, sedes: sites }) },
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(CitaBookingComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text)) as HTMLButtonElement | undefined;
    const choose = async (select: number, value: string) => {
      const s = el.querySelectorAll('select')[select];
      s.value = value;
      s.dispatchEvent(new Event('change'));
      await settle();
    };
    const findPatient = async (text = 'Luna') => {
      const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
      input.value = text;
      input.dispatchEvent(new Event('input'));
      button('Buscar')!.click();
      await settle();
      button('Luna')!.click();
      await settle();
    };
    const pickSlot = async () => {
      (el.querySelector('app-slot-picker ul button') as HTMLButtonElement).click();
      await settle();
    };
    return { fixture, el, settle, button, choose, findPatient, pickSlot };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<AgendaService>('AgendaService', [
      'services', 'rules', 'myPatients', 'staff', 'searchPatients', 'slots', 'book',
    ]);
    service.services.and.resolveTo([
      { id: 'v1', nombre: 'Consulta', duracionMinutos: 30, activo: true },
      { id: 'v2', nombre: 'Retirado', duracionMinutos: 15, activo: false },
    ]);
    service.rules.and.resolveTo({ plazoCancelacionHoras: 24, plazoReprogramacionHoras: 12, confirmacionAutomatica: false, textoCancelacion: 'Avise con tiempo.' });
    service.myPatients.and.resolveTo([
      { id: 'p1', nombre: 'Rocky', clinicaId: 'c1', clinica: 'Clínica' },
      { id: 'p9', nombre: 'Otra clínica', clinicaId: 'c2', clinica: 'Otra' },
    ]);
    service.staff.and.resolveTo([{ id: 'f1', nombre: 'Dra. Rojas', roles: ['VETERINARIO'], estado: 'ACTIVO', sedes: [] }]);
    service.searchPatients.and.resolveTo([{ id: 'p1', nombre: 'Luna' }]);
    service.slots.and.resolveTo([SLOT]);
    service.book.and.resolveTo(BOOKED);
  });

  it('shows the clinic rule and only the active services', async () => {
    const { el } = await setup();

    expect(el.textContent).toContain('Avise con tiempo.');
    expect(el.textContent).toContain('Consulta (30 min)');
    expect(el.textContent).not.toContain('Retirado');
  });

  it('books with the patient, the site, the service, the slot and the reason, and opens the appointment', async () => {
    const { el, button, choose, findPatient, pickSlot, settle } = await setup();
    await choose(0, 's2');
    await choose(1, 'v1');
    await findPatient();
    await pickSlot();
    const reason = el.querySelector('textarea')!;
    reason.value = ' Vacuna anual ';
    reason.dispatchEvent(new Event('input'));

    button('Reservar cita')!.click();
    await settle();

    expect(service.book).toHaveBeenCalledOnceWith(
      { sedeId: 's2', servicioId: 'v1', pacienteId: 'p1', profesionalId: 'f1', inicio: SLOT.desde, motivo: 'Vacuna anual' },
      jasmine.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(navigate).toHaveBeenCalledWith(['/agenda', 'new1']);
  });

  it('preselects the only site and sends no reason as null', async () => {
    const { button, choose, findPatient, pickSlot, settle } = await setup(['RECEPCION'], [{ id: 's1', nombre: 'Sede Centro' }]);
    await choose(1, 'v1');
    await findPatient();
    await pickSlot();

    button('Reservar cita')!.click();
    await settle();

    expect(service.book.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sedeId: 's1', motivo: null }));
  });

  it('asks for everything before it books', async () => {
    const { el, button, settle } = await setup();

    button('Reservar cita')!.click();
    await settle();

    expect(service.book).not.toHaveBeenCalled();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('Elige la sede, el servicio, el paciente y un horario');
  });

  it('retries a failed attempt with the same key (a lost answer) but starts a new one after a refusal or another slot', async () => {
    const { button, choose, findPatient, pickSlot, settle } = await setup();
    await choose(0, 's1');
    await choose(1, 'v1');
    await findPatient();
    await pickSlot();

    service.book.and.rejectWith(new HttpErrorResponse({ status: 0 }));
    button('Reservar cita')!.click();
    await settle();
    button('Reservar cita')!.click();
    await settle();
    const [first, second] = service.book.calls.allArgs().map((a) => a[1]);
    expect(second).toBe(first);

    service.book.and.rejectWith(new HttpErrorResponse({ status: 409, error: { detail: 'El horario ya no está disponible' } }));
    button('Reservar cita')!.click();
    await settle();
    button('Reservar cita')!.click();
    await settle();
    const keys = service.book.calls.allArgs().map((a) => a[1]);
    expect(keys[2]).toBe(first);
    expect(keys[3]).not.toBe(first);

    await pickSlot();
    button('Reservar cita')!.click();
    await settle();
    expect(service.book.calls.mostRecent().args[1]).not.toBe(keys[3]);
  });

  it('shows why a booking was refused, or a generic message', async () => {
    const { el, button, choose, findPatient, pickSlot, settle } = await setup();
    await choose(0, 's1');
    await choose(1, 'v1');
    await findPatient();
    await pickSlot();

    service.book.and.rejectWith(new HttpErrorResponse({ status: 409, error: { detail: 'El horario ya no está disponible' } }));
    button('Reservar cita')!.click();
    await settle();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('ya no está disponible');

    service.book.and.rejectWith(new HttpErrorResponse({ status: 500 }));
    button('Reservar cita')!.click();
    await settle();
    expect(el.querySelector('[role=alert]')!.textContent).toContain('No se pudo reservar');
  });

  it('ignores a second click while the booking is being made', async () => {
    let finish!: (c: Cita) => void;
    service.book.and.returnValue(new Promise((r) => (finish = r)));
    const { fixture, button, choose, findPatient, pickSlot, settle } = await setup();
    await choose(0, 's1');
    await choose(1, 'v1');
    await findPatient();
    await pickSlot();

    button('Reservar cita')!.click();
    await (fixture.componentInstance as unknown as { submit(): Promise<void> }).submit();
    finish(BOOKED);
    await settle();

    expect(service.book).toHaveBeenCalledTimes(1);
  });

  it('searches patients only with text, says when there are none, and lets the staff change the choice', async () => {
    const { el, button, findPatient, settle } = await setup();

    button('Buscar')!.click();
    await settle();
    expect(service.searchPatients).not.toHaveBeenCalled();

    service.searchPatients.and.resolveTo([]);
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    button('Buscar')!.click();
    await settle();
    expect(el.textContent).toContain('No hay pacientes con ese nombre');

    service.searchPatients.and.resolveTo([{ id: 'p1', nombre: 'Luna' }]);
    await findPatient();
    expect(el.querySelector('legend + p')!.textContent).toContain('Luna');
    button('Cambiar')!.click();
    await settle();
    expect(el.querySelector('input[type=search]')).not.toBeNull();
  });

  it('treats a failed patient search as no results', async () => {
    service.searchPatients.and.rejectWith(new Error('x'));
    const { el, button, settle } = await setup();
    const input = el.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'Luna';
    input.dispatchEvent(new Event('input'));

    button('Buscar')!.click();
    await settle();

    expect(el.textContent).toContain('No hay pacientes con ese nombre');
  });

  it('lets a guardian choose among their own patients of this clinic only', async () => {
    const { el, button, settle } = await setup(['APODERADO']);

    expect(el.querySelector('input[type=search]')).toBeNull();
    expect(el.textContent).toContain('Rocky');
    expect(el.textContent).not.toContain('Otra clínica');
    expect(service.searchPatients).not.toHaveBeenCalled();

    button('Rocky')!.click();
    await settle();
    expect(el.querySelector('legend + p')!.textContent).toContain('Rocky');
  });

  it('tells a guardian without patients in this clinic that they have none', async () => {
    service.myPatients.and.resolveTo([]);
    const { el } = await setup(['APODERADO']);

    expect(el.textContent).toContain('No tienes pacientes vinculados en esta clínica');
  });

  it('says it cannot load when the services cannot be read', async () => {
    service.services.and.rejectWith(new Error('x'));
    const { el } = await setup();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
  });

  it('has no accessibility violations (axe)', async () => {
    const { el, choose, settle } = await setup();
    document.body.appendChild(el);
    await choose(0, 's1');
    await choose(1, 'v1');

    const result = await axe.run(el, { rules: { region: { enabled: false } } });
    el.remove();
    await settle();

    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });
});

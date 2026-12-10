import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import * as axe from 'axe-core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Role } from '../../core/clinic/models/clinic.model';
import { AgendaService } from './agenda.service';
import { Cita } from './models/agenda.model';
import { CitaDetailComponent } from './cita-detail.component';

const CITA: Cita = {
  id: 'c1', sedeId: 's1', pacienteId: 'p1', servicioId: 'v1', profesionalId: 'f1',
  inicio: '2026-10-20T13:00:00Z', fin: '2026-10-20T13:30:00Z', estado: 'CONFIRMADA', motivo: 'Vacuna', via: 'PORTAL', version: 2,
};

describe('CitaDetailComponent', () => {
  let service: jasmine.SpyObj<AgendaService>;

  const setup = async (roles: Role[] = ['RECEPCION']) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: AgendaService, useValue: service },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'c1' }) } } },
        { provide: ClinicService, useValue: { hasAnyRole: (allowed: Role[]) => allowed.some((r) => roles.includes(r)) } },
      ],
    });
    const fixture = TestBed.createComponent(CitaDetailComponent);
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
    return { fixture, el, settle, button };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<AgendaService>('AgendaService', [
      'get', 'history', 'rules', 'act', 'cancel', 'reschedule', 'ics', 'services', 'staff', 'patient', 'myPatients', 'slots',
    ]);
    service.get.and.resolveTo(CITA);
    service.history.and.resolveTo([{ accion: 'CONFIRMAR', aEstado: 'CONFIRMADA', por: 'u1', en: '2026-10-19T15:00:00Z', motivo: 'Por teléfono' }]);
    service.rules.and.resolveTo({ plazoCancelacionHoras: 24, plazoReprogramacionHoras: 12, confirmacionAutomatica: false, textoCancelacion: 'Avise con tiempo.' });
    service.services.and.resolveTo([{ id: 'v1', nombre: 'Vacunación', duracionMinutos: 30, activo: true }]);
    service.staff.and.resolveTo([{ id: 'f1', nombre: 'Dra. Rojas', roles: ['VETERINARIO'], estado: 'ACTIVO', sedes: [] }]);
    service.patient.and.resolveTo({ id: 'p1', nombre: 'Luna' });
    service.myPatients.and.resolveTo([{ id: 'p1', nombre: 'Rocky', clinicaId: 'c', clinica: 'Clínica' }]);
    service.slots.and.resolveTo([{ profesionalId: 'f1', sedeId: 's1', desde: '2026-10-20T15:00:00Z', hasta: '2026-10-20T15:30:00Z' }]);
  });

  it('shows the appointment with names, when, reason and history', async () => {
    const { el } = await setup();

    expect(el.querySelector('h1')!.textContent).toContain('Luna');
    for (const text of ['Confirmada', 'Vacunación', 'Dra. Rojas', 'Vacuna', 'Historial', 'Confirmada', 'Por teléfono']) {
      expect(el.textContent).toContain(text);
    }
    expect(el.textContent).toContain('octubre');
  });

  it('offers reception the actions of a confirmed appointment: arrival, no-show, reschedule, cancel', async () => {
    const { button } = await setup(['RECEPCION']);

    for (const text of ['Llegó el paciente', 'No asistió', 'Reprogramar', 'Cancelar cita']) {
      expect(button(text)).toBeDefined();
    }
    expect(button('Iniciar atención')).toBeUndefined();
  });

  it('a technician can register the arrival but not a no-show', async () => {
    const { button } = await setup(['TECNICO']);

    expect(button('Llegó el paciente')).toBeDefined();
    expect(button('No asistió')).toBeUndefined();
  });

  it('runs an action with the version it read and shows the new state', async () => {
    service.act.and.resolveTo({ ...CITA, estado: 'EN_SALA_ESPERA', version: 3 });
    const { el, button, settle } = await setup();

    button('Llegó el paciente')!.click();
    await settle();

    expect(service.act).toHaveBeenCalledWith(CITA, 'llegada');
    expect(el.textContent).toContain('En sala de espera');
    expect(service.history).toHaveBeenCalledTimes(2);
    expect(button('Iniciar atención')).toBeDefined();
  });

  it('only a veterinarian or the administrator can finish an attention', async () => {
    service.get.and.resolveTo({ ...CITA, estado: 'EN_ATENCION' });
    expect((await setup(['TECNICO'])).button('Terminar atención')).toBeUndefined();

    TestBed.resetTestingModule();
    expect((await setup(['VETERINARIO'])).button('Terminar atención')).toBeDefined();
  });

  it('a requested appointment can be confirmed, and nothing is offered once it was attended or cancelled', async () => {
    service.get.and.resolveTo({ ...CITA, estado: 'SOLICITADA' });
    expect((await setup(['APODERADO'])).button('Confirmar')).toBeDefined();

    TestBed.resetTestingModule();
    service.get.and.resolveTo({ ...CITA, estado: 'ATENDIDA' });
    const done = await setup(['RECEPCION']);
    expect(done.button('Cancelar cita')).toBeUndefined();
    expect(done.button('Reprogramar')).toBeUndefined();
    expect(done.button('Llegó el paciente')).toBeUndefined();
  });

  it('cancels with the reason typed, after showing the clinic\'s rule', async () => {
    service.cancel.and.resolveTo({ ...CITA, estado: 'CANCELADA', version: 3 });
    const { el, button, settle } = await setup();

    button('Cancelar cita')!.click();
    await settle();
    expect(el.textContent).toContain('Avise con tiempo.');
    expect(el.textContent).toContain('24 horas');
    const reason = el.querySelector('textarea')!;
    reason.value = '  Cambio de planes ';
    reason.dispatchEvent(new Event('input'));
    button('Cancelar la cita')!.click();
    await settle();

    expect(service.cancel).toHaveBeenCalledWith(CITA, 'Cambio de planes');
    expect(el.textContent).toContain('Cancelada');
    expect(el.querySelector('textarea')).toBeNull();
  });

  it('cancels without a reason as null, and can keep the appointment instead', async () => {
    service.cancel.and.resolveTo({ ...CITA, estado: 'CANCELADA' });
    const { el, button, settle } = await setup();

    button('Cancelar cita')!.click();
    await settle();
    button('No cancelar')!.click();
    await settle();
    expect(el.querySelector('textarea')).toBeNull();

    button('Cancelar cita')!.click();
    await settle();
    button('Cancelar la cita')!.click();
    await settle();
    expect(service.cancel).toHaveBeenCalledWith(CITA, null);
  });

  it('shows the API\'s reason when it refuses (outside the deadline, slot taken…)', async () => {
    service.cancel.and.rejectWith(new HttpErrorResponse({ status: 400, error: { detail: 'Fuera del plazo de la clínica hay que indicar el motivo' } }));
    const { el, button, settle } = await setup();

    button('Cancelar cita')!.click();
    await settle();
    button('Cancelar la cita')!.click();
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('Fuera del plazo');
    expect(button('Cancelar la cita')).toBeDefined();
  });

  it('falls back to a generic message when the refusal has no text', async () => {
    service.act.and.rejectWith(new HttpErrorResponse({ status: 409 }));
    const { el, button, settle } = await setup();

    button('Llegó el paciente')!.click();
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No se pudo completar');
  });

  it('reschedules to the slot chosen, with the reason typed', async () => {
    service.reschedule.and.resolveTo({ ...CITA, inicio: '2026-10-20T15:00:00Z', version: 3 });
    const { el, button, settle } = await setup();

    button('Reprogramar')!.click();
    await settle();
    expect(button('Reprogramar a este horario')!.disabled).toBeTrue();
    expect(el.textContent).toContain('12 horas');

    (el.querySelector('app-slot-picker ul button') as HTMLButtonElement).click();
    await settle();
    const reason = el.querySelector('textarea')!;
    reason.value = 'Viaje';
    reason.dispatchEvent(new Event('input'));
    button('Reprogramar a este horario')!.click();
    await settle();

    expect(service.reschedule).toHaveBeenCalledWith(CITA, 'f1', '2026-10-20T15:00:00Z', 'Viaje');
    expect(el.querySelector('app-slot-picker')).toBeNull();
  });

  it('does not reschedule without a chosen slot', async () => {
    const { fixture, button, settle } = await setup();
    button('Reprogramar')!.click();
    await settle();

    await (fixture.componentInstance as unknown as { confirmReschedule(): Promise<void> }).confirmReschedule();

    expect(service.reschedule).not.toHaveBeenCalled();
  });

  it('saves the appointment as a calendar file', async () => {
    service.ics.and.resolveTo('BEGIN:VCALENDAR');
    const created: Blob[] = [];
    spyOn(URL, 'createObjectURL').and.callFake((b) => (created.push(b as Blob), 'blob:x'));
    const revoke = spyOn(URL, 'revokeObjectURL');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    const { button, settle } = await setup();

    button('Agregar a mi calendario')!.click();
    await settle();

    expect(service.ics).toHaveBeenCalledWith('c1');
    expect(created[0].type).toContain('text/calendar');
    expect(click).toHaveBeenCalled();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('says when the calendar file cannot be made', async () => {
    service.ics.and.rejectWith(new Error('x'));
    const { el, button, settle } = await setup();

    button('Agregar a mi calendario')!.click();
    await settle();

    expect(el.querySelector('[role=alert]')!.textContent).toContain('No pudimos generar');
  });

  it('shows a guardian the appointment with the patient name from their own list, and no history', async () => {
    const { el } = await setup(['APODERADO']);

    expect(service.patient).not.toHaveBeenCalled();
    expect(service.history).not.toHaveBeenCalled();
    expect(el.querySelector('h1')!.textContent).toContain('Rocky');
    expect(el.textContent).not.toContain('Historial');
  });

  it('says the appointment does not exist on a 404 and that it could not load on any other failure', async () => {
    service.get.and.rejectWith(new HttpErrorResponse({ status: 404 }));
    expect((await setup()).el.querySelector('[role=alert]')!.textContent).toContain('no existe');

    TestBed.resetTestingModule();
    service.get.and.rejectWith(new HttpErrorResponse({ status: 500 }));
    expect((await setup()).el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar');
  });

  it('works without rules or history when those calls fail, and writes each history action', async () => {
    service.rules.and.rejectWith(new Error('x'));
    service.history.and.rejectWith(new Error('x'));
    const { el, button, settle } = await setup();

    expect(el.querySelector('h1')).not.toBeNull();
    expect(el.textContent).not.toContain('Historial');
    button('Cancelar cita')!.click();
    await settle();
    expect(el.textContent).not.toContain('horas antes');
  });

  it('has no accessibility violations (axe)', async () => {
    const { el, settle, button } = await setup();
    document.body.appendChild(el);
    button('Cancelar cita')!.click();
    await settle();

    const result = await axe.run(el, { rules: { region: { enabled: false } } });
    el.remove();

    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTestTranslate } from '../../../testing/translate';
import { ClinicService } from '../../core/clinic/clinic.service';
import { Role } from '../../core/clinic/models/clinic.model';
import { AgendaComponent } from './agenda.component';
import { AgendaService } from './agenda.service';
import { Cita } from './models/agenda.model';

const cita = (id: string, inicio: string, estado: Cita['estado'] = 'CONFIRMADA'): Cita => ({
  id,
  sedeId: 's1',
  pacienteId: 'p1',
  servicioId: 'v1',
  profesionalId: 'f1',
  inicio,
  fin: inicio.replace(':00:00Z', ':30:00Z'),
  estado,
  via: 'PORTAL',
  version: 1,
});

describe('AgendaComponent', () => {
  let service: jasmine.SpyObj<AgendaService>;

  const setup = async (roles: Role[] = ['RECEPCION']) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: AgendaService, useValue: service },
        {
          provide: ClinicService,
          useValue: {
            hasAnyRole: (allowed: Role[]) => allowed.some((r) => roles.includes(r)),
            active: () => ({ id: 'c1', nombre: 'Clínica', roles, sedes: [{ id: 's1', nombre: 'Sede Centro' }, { id: 's2', nombre: 'Sede Este' }] }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AgendaComponent);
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
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === text) as HTMLButtonElement;
    return { fixture, el, settle, button };
  };

  beforeEach(() => {
    service = jasmine.createSpyObj<AgendaService>('AgendaService', ['calendar', 'mine', 'myPatients', 'services', 'staff', 'patient']);
    service.calendar.and.resolveTo([cita('c2', '2026-10-20T15:00:00Z'), cita('c1', '2026-10-20T13:00:00Z', 'SOLICITADA')]);
    service.mine.and.resolveTo([]);
    service.myPatients.and.resolveTo([]);
    service.services.and.resolveTo([{ id: 'v1', nombre: 'Consulta', duracionMinutos: 30, activo: true }]);
    service.staff.and.resolveTo([
      { id: 'f1', nombre: 'Dra. Rojas', roles: ['VETERINARIO'], estado: 'ACTIVO', sedes: [] },
      { id: 'f2', nombre: 'Rec. Ana', roles: ['RECEPCION'], estado: 'ACTIVO', sedes: [] },
      { id: 'f3', nombre: 'Dr. Suspendido', roles: ['VETERINARIO'], estado: 'SUSPENDIDO', sedes: [] },
    ]);
    service.patient.and.resolveTo({ id: 'p1', nombre: 'Luna' });
  });

  it('shows the day in order, with time, patient, service, professional and state, each linking to its page', async () => {
    const { el } = await setup();

    const items = el.querySelectorAll('li a');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Luna');
    expect(items[0].textContent).toContain('Consulta');
    expect(items[0].textContent).toContain('Dra. Rojas');
    expect(items[0].textContent).toContain('Solicitada');
    expect(items[1].textContent).toContain('Confirmada');
    expect(items[0].getAttribute('href')).toContain('/c1');
  });

  it('asks the calendar for the whole day in the clinic zone', async () => {
    await setup();

    const filter = service.calendar.calls.mostRecent().args[0];
    expect(new Date(filter.hasta).getTime() - new Date(filter.desde).getTime()).toBe(24 * 3600 * 1000);
    expect(filter.sedeId).toBeUndefined();
    expect(filter.profesional).toBeUndefined();
  });

  it('offers only active clinical professionals in the filter', async () => {
    const { el } = await setup();

    const options = [...el.querySelectorAll('select')[1].querySelectorAll('option')].map((o) => o.textContent!.trim());
    expect(options).toEqual(['Todos', 'Dra. Rojas']);
  });

  it('filters by site and by professional', async () => {
    const { el, settle } = await setup();
    const [site, professional] = [...el.querySelectorAll('select')];

    site.value = 's2';
    site.dispatchEvent(new Event('change'));
    await settle();
    expect(service.calendar.calls.mostRecent().args[0].sedeId).toBe('s2');

    professional.value = 'f1';
    professional.dispatchEvent(new Event('change'));
    await settle();
    expect(service.calendar.calls.mostRecent().args[0].profesional).toBe('f1');
  });

  it('moves a day at a time, a week at a time in the week view, and goes back to today', async () => {
    const { button, settle } = await setup();
    const range = () => {
      const f = service.calendar.calls.mostRecent().args[0];
      return (new Date(f.hasta).getTime() - new Date(f.desde).getTime()) / 3600000;
    };
    const first = new Date(service.calendar.calls.mostRecent().args[0].desde).getTime();

    button('Siguiente →').click();
    await settle();
    expect(new Date(service.calendar.calls.mostRecent().args[0].desde).getTime() - first).toBe(24 * 3600 * 1000);

    button('Semana').click();
    await settle();
    expect(range()).toBe(7 * 24);
    const weekStart = new Date(service.calendar.calls.mostRecent().args[0].desde).getTime();

    button('Siguiente →').click();
    await settle();
    expect(new Date(service.calendar.calls.mostRecent().args[0].desde).getTime() - weekStart).toBe(7 * 24 * 3600 * 1000);

    button('Hoy').click();
    await settle();
    button('← Anterior').click();
    await settle();
    expect(service.calendar.calls.count()).toBeGreaterThan(5);

    button('Día').click();
    await settle();
    expect(range()).toBe(24);
  });

  it('groups a week by day', async () => {
    service.calendar.and.resolveTo([cita('a', '2026-10-20T13:00:00Z'), cita('b', '2026-10-22T13:00:00Z')]);
    const { el, button, settle } = await setup();
    button('Semana').click();
    await settle();

    expect(el.querySelectorAll('section h2').length).toBe(2);
  });

  it('says so when there are no appointments and when the agenda cannot be loaded', async () => {
    service.calendar.and.resolveTo([]);
    const none = await setup();
    expect(none.el.textContent).toContain('No hay citas');

    TestBed.resetTestingModule();
    service.calendar.and.rejectWith(new Error('x'));
    const failed = await setup();
    expect(failed.el.querySelector('[role=alert]')!.textContent).toContain('No pudimos cargar la agenda');
  });

  it('shows a guardian the upcoming appointments of their own patients, without filters', async () => {
    service.mine.and.resolveTo([cita('c1', '2026-10-20T13:00:00Z')]);
    service.myPatients.and.resolveTo([{ id: 'p1', nombre: 'Rocky', clinicaId: 'c1', clinica: 'Clínica' }]);
    const { el } = await setup(['APODERADO']);

    expect(el.textContent).toContain('Rocky');
    expect(el.querySelector('select')).toBeNull();
    expect(service.calendar).not.toHaveBeenCalled();
    expect(service.patient).not.toHaveBeenCalled();
  });

  it('tells a guardian without appointments that they have none', async () => {
    const { el } = await setup(['APODERADO']);

    expect(el.textContent).toContain('No tienes citas próximas');
  });

  it('ignores an older answer that arrives after a newer one', async () => {
    let releaseFirst!: (v: Cita[]) => void;
    service.calendar.and.returnValues(new Promise((r) => (releaseFirst = r)), Promise.resolve([cita('new', '2026-10-20T13:00:00Z')]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideTestTranslate(),
        { provide: AgendaService, useValue: service },
        { provide: ClinicService, useValue: { hasAnyRole: (a: Role[]) => a.includes('RECEPCION'), active: () => ({ sedes: [] }) } },
      ],
    });
    const fixture = TestBed.createComponent(AgendaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Siguiente →')!.click();
    await fixture.whenStable();
    releaseFirst([cita('old1', '2026-10-20T13:00:00Z'), cita('old2', '2026-10-20T14:00:00Z')]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(el.querySelectorAll('li a').length).toBe(1);
  });
});

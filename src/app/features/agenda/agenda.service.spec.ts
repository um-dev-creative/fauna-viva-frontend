import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AgendaService } from './agenda.service';
import { Cita } from './models/agenda.model';

const CITA = { id: 'c1', version: 3 } as Cita;

describe('AgendaService', () => {
  let service: AgendaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AgendaService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('asks for the calendar with only the filters that were given', async () => {
    const done = service.calendar({ desde: 'a', hasta: 'b', sedeId: 's1', profesional: '', servicioId: undefined });
    const req = http.expectOne((r) => r.url === '/api/v1/calendario');
    expect(req.request.params.get('desde')).toBe('a');
    expect(req.request.params.get('sedeId')).toBe('s1');
    expect(req.request.params.has('profesional')).toBeFalse();
    expect(req.request.params.has('servicioId')).toBeFalse();
    req.flush([CITA]);
    expect((await done).length).toBe(1);
  });

  it('reads my appointments, one appointment, its history and the rules', async () => {
    const mine = service.mine();
    http.expectOne('/api/v1/me/citas').flush([]);
    await mine;
    const one = service.get('c1');
    http.expectOne('/api/v1/citas/c1').flush(CITA);
    expect((await one).id).toBe('c1');
    const history = service.history('c1');
    http.expectOne('/api/v1/citas/c1/historial').flush([]);
    await history;
    const rules = service.rules();
    http.expectOne('/api/v1/citas/reglas').flush({ plazoCancelacionHoras: 24 });
    expect((await rules).plazoCancelacionHoras).toBe(24);
  });

  it('asks for the free slots of a site and a service', async () => {
    const done = service.slots({ sedeId: 's1', servicioId: 'v1', desde: 'a', hasta: 'b' });
    const req = http.expectOne((r) => r.url === '/api/v1/disponibilidad');
    expect(req.request.params.get('sedeId')).toBe('s1');
    expect(req.request.params.get('servicioId')).toBe('v1');
    expect(req.request.params.has('profesional')).toBeFalse();
    req.flush([]);
    await done;
  });

  it('books with the Idempotency-Key it was given', async () => {
    const body = { sedeId: 's', servicioId: 'v', pacienteId: 'p', profesionalId: 'f', inicio: 'i', motivo: null };
    const done = service.book(body, 'key-1');
    const req = http.expectOne('/api/v1/citas');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(req.request.body).toEqual(body);
    req.flush(CITA);
    await done;
  });

  it('runs an action with the version it read in If-Match', async () => {
    const done = service.act(CITA, 'llegada');
    const req = http.expectOne('/api/v1/citas/c1/llegada');
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('If-Match')).toBe('"3"');
    req.flush(CITA);
    await done;
  });

  it('cancels and reschedules with If-Match', async () => {
    const cancel = service.cancel(CITA, 'cambio de planes');
    const c = http.expectOne('/api/v1/citas/c1/cancelar');
    expect(c.request.headers.get('If-Match')).toBe('"3"');
    expect(c.request.body).toEqual({ motivo: 'cambio de planes' });
    c.flush(CITA);
    await cancel;

    const move = service.reschedule(CITA, 'f2', '2026-10-20T14:00:00Z', null);
    const r = http.expectOne('/api/v1/citas/c1/reprogramar');
    expect(r.request.headers.get('If-Match')).toBe('"3"');
    expect(r.request.body).toEqual({ profesionalId: 'f2', inicio: '2026-10-20T14:00:00Z', motivo: null });
    r.flush(CITA);
    await move;
  });

  it('reads the calendar file as text', async () => {
    const done = service.ics('c1');
    const req = http.expectOne('/api/v1/citas/c1/ics');
    expect(req.request.responseType).toBe('text');
    req.flush('BEGIN:VCALENDAR');
    expect(await done).toBe('BEGIN:VCALENDAR');
  });

  it('reads patients, services and staff', async () => {
    const search = service.searchPatients(' Luna ');
    const s = http.expectOne((r) => r.url === '/api/v1/pacientes');
    expect(s.request.params.get('q')).toBe('Luna');
    s.flush([]);
    await search;
    const one = service.patient('p1');
    http.expectOne('/api/v1/pacientes/p1').flush({ id: 'p1', nombre: 'Luna' });
    await one;
    const own = service.myPatients();
    http.expectOne('/api/v1/me/pacientes').flush([]);
    await own;
    const services = service.services();
    http.expectOne('/api/v1/servicios').flush([]);
    await services;
    const staff = service.staff();
    http.expectOne('/api/v1/personal').flush([]);
    await staff;
  });
});

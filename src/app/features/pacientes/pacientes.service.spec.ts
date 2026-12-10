import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PacientesService, etagOf } from './pacientes.service';
import { Alerta } from './models/paciente.model';

class TestableService extends PacientesService {
  sent: { url: string; file: File }[] = [];
  fail = false;
  protected override async put(url: string, file: File): Promise<void> {
    if (this.fail) throw new Error('refused');
    this.sent.push({ url, file });
  }
}

describe('PacientesService', () => {
  let service: TestableService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: PacientesService, useClass: TestableService }],
    });
    service = TestBed.inject(PacientesService) as TestableService;
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('writes the ETag as the version between quotes', () => {
    expect(etagOf(7)).toBe('"7"');
  });

  it('searches with only the filters that have text, trimmed', async () => {
    const done = service.search({ q: ' luna ', chip: '', apoderado: undefined, estado: 'ACTIVO' });
    const req = http.expectOne((r) => r.url === '/api/v1/pacientes');
    expect(req.request.params.get('q')).toBe('luna');
    expect(req.request.params.has('chip')).toBeFalse();
    expect(req.request.params.has('apoderado')).toBeFalse();
    expect(req.request.params.get('estado')).toBe('ACTIVO');
    req.flush([{ id: 'p1' }]);
    expect((await done).length).toBe(1);
  });

  it('reads one patient', async () => {
    const done = service.get('p1');
    http.expectOne('/api/v1/pacientes/p1').flush({ id: 'p1' });
    expect((await done).id).toBe('p1');
  });

  it('registers a patient', async () => {
    const done = service.register({ nombre: 'Luna', especieId: 's', apoderadoId: 'a' });
    const req = http.expectOne('/api/v1/pacientes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body.nombre).toBe('Luna');
    req.flush({ id: 'p1' });
    expect((await done).id).toBe('p1');
  });

  it('changes a patient with the version it read in If-Match', async () => {
    const done = service.update('p1', 4, { estado: 'FALLECIDO' });
    const req = http.expectOne('/api/v1/pacientes/p1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('If-Match')).toBe('"4"');
    expect(req.request.body).toEqual({ estado: 'FALLECIDO' });
    req.flush({ id: 'p1' });
    await done;
  });

  it('adds an alert and switches it off with its own version', async () => {
    const add = service.addAlert('p1', 'ALERGIA', 'Penicilina');
    const created = http.expectOne('/api/v1/pacientes/p1/alertas');
    expect(created.request.body).toEqual({ tipo: 'ALERGIA', descripcion: 'Penicilina' });
    created.flush({ id: 'al1' });
    await add;

    const alert: Alerta = { id: 'al1', tipo: 'ALERGIA', descripcion: 'Penicilina', activa: true, version: 2 };
    const off = service.switchOffAlert('p1', alert);
    const req = http.expectOne('/api/v1/pacientes/p1/alertas/al1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.headers.get('If-Match')).toBe('"2"');
    expect(req.request.body).toEqual({ activa: false });
    req.flush({ ...alert, activa: false });
    expect((await off).activa).toBeFalse();
  });

  it('lists the guardians, searches guardians, species and breeds of a species', async () => {
    const guardians = service.guardians('p1');
    http.expectOne('/api/v1/pacientes/p1/apoderados').flush([]);
    await guardians;

    const found = service.searchGuardians(' Pérez ');
    const search = http.expectOne((r) => r.url === '/api/v1/apoderados');
    expect(search.request.params.get('q')).toBe('Pérez');
    search.flush([]);
    await found;

    const species = service.species();
    http.expectOne('/api/v1/especies').flush([]);
    await species;

    const breeds = service.breeds('s1');
    const req = http.expectOne((r) => r.url === '/api/v1/catalogos/RAZA');
    expect(req.request.params.get('especieId')).toBe('s1');
    req.flush([]);
    await breeds;
  });

  it('reads the address of the photo', async () => {
    const done = service.photo('p1');
    http.expectOne('/api/v1/pacientes/p1/foto').flush({ url: 'https://store/x', expiraEn: 'later' });
    expect((await done).url).toBe('https://store/x');
  });

  it('uploads the photo with the type the address is signed for', async () => {
    const file = new File(['x'], 'luna.png', { type: 'image/png' });
    const done = service.uploadPhoto('p1', file);
    const req = http.expectOne('/api/v1/pacientes/p1/foto');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ contentType: 'image/png' });
    req.flush({ url: 'https://store/put', expiraEn: 'later' });
    await done;
    expect(service.sent).toEqual([{ url: 'https://store/put', file }]);
  });

  it('does not hide a refusal of the store', async () => {
    service.fail = true;
    const done = service.uploadPhoto('p1', new File(['x'], 'a.png', { type: 'image/png' }));
    http.expectOne('/api/v1/pacientes/p1/foto').flush({ url: 'https://store/put', expiraEn: 'later' });
    await expectAsync(done).toBeRejected();
  });

  it('reads my patients and one of them', async () => {
    const all = service.mine();
    http.expectOne('/api/v1/me/pacientes').flush([]);
    await all;
    const one = service.myPatient('p9');
    http.expectOne('/api/v1/me/pacientes/p9').flush({ id: 'p9' });
    expect((await one).id).toBe('p9');
  });
});

describe('PacientesService (the real PUT)', () => {
  it('sends the file with its type and fails when the store answers an error', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const service = TestBed.inject(PacientesService) as unknown as { put(url: string, file: File): Promise<void> };
    const file = new File(['x'], 'a.webp', { type: 'image/webp' });
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 200 }));

    await service.put('https://store/put', file);

    const [url, init] = fetchSpy.calls.mostRecent().args as [string, RequestInit];
    expect(url).toBe('https://store/put');
    expect(init.method).toBe('PUT');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('image/webp');

    fetchSpy.and.resolveTo(new Response(null, { status: 403 }));
    await expectAsync(service.put('https://store/put', file)).toBeRejectedWithError(/403/);
  });
});

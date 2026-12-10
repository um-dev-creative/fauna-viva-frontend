import { TestBed } from '@angular/core/testing';
import { AgendaService } from './agenda.service';
import { AgendaLookups } from './lookups';

describe('AgendaLookups', () => {
  let service: jasmine.SpyObj<AgendaService>;
  let lookups: AgendaLookups;

  beforeEach(() => {
    service = jasmine.createSpyObj<AgendaService>('AgendaService', ['services', 'staff', 'patient']);
    TestBed.configureTestingModule({ providers: [AgendaLookups, { provide: AgendaService, useValue: service }] });
    lookups = TestBed.inject(AgendaLookups);
  });

  it('names services and professionals once the catalogs are loaded, and shows a dash before', async () => {
    service.services.and.resolveTo([{ id: 'v1', nombre: 'Consulta', duracionMinutos: 30, activo: true }]);
    service.staff.and.resolveTo([{ id: 'f1', nombre: 'Dra. Rojas', roles: ['VETERINARIO'], estado: 'ACTIVO', sedes: [] }]);
    expect(lookups.serviceName('v1')).toBe('—');

    await lookups.loadCatalogs();

    expect(lookups.serviceName('v1')).toBe('Consulta');
    expect(lookups.professionalName('f1')).toBe('Dra. Rojas');
    expect(lookups.serviceName('x')).toBe('—');
    expect(lookups.professionalName('x')).toBe('—');
    expect(lookups.services().length).toBe(1);
    expect(lookups.professionals().length).toBe(1);
  });

  it('leaves the catalogs empty when they cannot be read', async () => {
    service.services.and.rejectWith(new Error('x'));
    service.staff.and.rejectWith(new Error('x'));

    await lookups.loadCatalogs();

    expect(lookups.services()).toEqual([]);
    expect(lookups.professionals()).toEqual([]);
  });

  it('learns patient names, asking only for the ones it does not know, and survives a failed lookup', async () => {
    service.patient.and.callFake(async (id: string) => {
      if (id === 'p3') throw new Error('gone');
      return { id, nombre: `Paciente ${id}` };
    });

    await lookups.learnPatients(['p1', 'p1', 'p2', 'p3'], [{ id: 'p2', nombre: 'Conocido' }]);

    expect(lookups.patientName('p1')).toBe('Paciente p1');
    expect(lookups.patientName('p2')).toBe('Conocido');
    expect(lookups.patientName('p3')).toBe('—');
    expect(service.patient).toHaveBeenCalledTimes(2);

    await lookups.learnPatients(['p1']);
    expect(service.patient).toHaveBeenCalledTimes(2);
  });
});

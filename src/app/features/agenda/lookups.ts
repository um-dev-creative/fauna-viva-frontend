import { Injectable, inject, signal } from '@angular/core';
import { AgendaService } from './agenda.service';
import { Profesional, Servicio } from './models/agenda.model';

/** The names an appointment needs to be readable (its service, professional and patient arrive as ids). One per screen. */
@Injectable()
export class AgendaLookups {
  private readonly service = inject(AgendaService);
  private readonly serviceMap = signal<Map<string, Servicio>>(new Map());
  private readonly staffMap = signal<Map<string, Profesional>>(new Map());
  private readonly patientMap = signal<Map<string, string>>(new Map());

  readonly services = () => [...this.serviceMap().values()];
  readonly professionals = () => [...this.staffMap().values()];

  /** Services and staff; a failure leaves the maps empty (the ids are then shown as «—»). */
  async loadCatalogs(): Promise<void> {
    const [services, staff] = await Promise.all([this.service.services().catch(() => []), this.service.staff().catch(() => [])]);
    this.serviceMap.set(new Map(services.map((s) => [s.id, s])));
    this.staffMap.set(new Map(staff.map((p) => [p.id, p])));
  }

  /** Learns the names of patients by id (the ones already known are not asked again). */
  async learnPatients(ids: readonly string[], known?: readonly { id: string; nombre: string }[]): Promise<void> {
    const names = new Map(this.patientMap());
    known?.forEach((p) => names.set(p.id, p.nombre));
    const missing = [...new Set(ids)].filter((id) => !names.has(id));
    const found = await Promise.all(missing.map((id) => this.service.patient(id).catch(() => null)));
    found.forEach((p) => p && names.set(p.id, p.nombre));
    this.patientMap.set(names);
  }

  serviceName = (id: string): string => this.serviceMap().get(id)?.nombre ?? '—';
  professionalName = (id: string): string => this.staffMap().get(id)?.nombre ?? '—';
  patientName = (id: string): string => this.patientMap().get(id) ?? '—';
}

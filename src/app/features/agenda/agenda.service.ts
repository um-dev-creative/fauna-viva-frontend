import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '@env/environment';
import { Cita, Cupo, PacienteResumen, EventoCita, FiltroCalendario, Profesional, ReglasCita, ReservarCita, Servicio } from './models/agenda.model';

const BASE = environment.apiBaseUrl;

// the ETag of an entity is its version between quotes
const ifMatch = (version: number): { headers: HttpHeaders } => ({ headers: new HttpHeaders({ 'If-Match': `"${version}"` }) });

const params = (values: Record<string, string | undefined | null>): HttpParams =>
  Object.entries(values).reduce((acc, [key, value]) => (value ? acc.set(key, value) : acc), new HttpParams());

export type Accion = 'confirmar' | 'llegada' | 'iniciar' | 'atender' | 'inasistencia';

/** The calls of the agenda screens; the clinic travels in `X-Clinic-Id` (interceptor) and the API decides who may do what. */
@Injectable({ providedIn: 'root' })
export class AgendaService {
  private readonly http = inject(HttpClient);

  calendar(filter: FiltroCalendario): Promise<Cita[]> {
    return firstValueFrom(
      this.http.get<Cita[]>(`${BASE}/calendario`, {
        params: params({ desde: filter.desde, hasta: filter.hasta, sedeId: filter.sedeId, profesional: filter.profesional, servicioId: filter.servicioId }),
      }),
    );
  }

  mine(): Promise<Cita[]> {
    return firstValueFrom(this.http.get<Cita[]>(`${BASE}/me/citas`));
  }

  get(id: string): Promise<Cita> {
    return firstValueFrom(this.http.get<Cita>(`${BASE}/citas/${id}`));
  }

  history(id: string): Promise<EventoCita[]> {
    return firstValueFrom(this.http.get<EventoCita[]>(`${BASE}/citas/${id}/historial`));
  }

  rules(): Promise<ReglasCita> {
    return firstValueFrom(this.http.get<ReglasCita>(`${BASE}/citas/reglas`));
  }

  slots(query: { sedeId: string; servicioId: string; profesional?: string; desde: string; hasta: string }): Promise<Cupo[]> {
    return firstValueFrom(this.http.get<Cupo[]>(`${BASE}/disponibilidad`, { params: params(query) }));
  }

  /** The `Idempotency-Key` makes a retry after a lost answer safe: the same key never books twice. */
  book(body: ReservarCita, idempotencyKey: string): Promise<Cita> {
    return firstValueFrom(
      this.http.post<Cita>(`${BASE}/citas`, body, { headers: new HttpHeaders({ 'Idempotency-Key': idempotencyKey }) }),
    );
  }

  act(cita: Cita, action: Accion): Promise<Cita> {
    return firstValueFrom(this.http.post<Cita>(`${BASE}/citas/${cita.id}/${action}`, null, ifMatch(cita.version)));
  }

  cancel(cita: Cita, motivo: string | null): Promise<Cita> {
    return firstValueFrom(this.http.post<Cita>(`${BASE}/citas/${cita.id}/cancelar`, { motivo }, ifMatch(cita.version)));
  }

  reschedule(cita: Cita, profesionalId: string, inicio: string, motivo: string | null): Promise<Cita> {
    return firstValueFrom(
      this.http.post<Cita>(`${BASE}/citas/${cita.id}/reprogramar`, { profesionalId, inicio, motivo }, ifMatch(cita.version)),
    );
  }

  /** The calendar file of one appointment, as text. A link cannot carry `X-Clinic-Id`, so it is fetched and saved by the screen. */
  ics(id: string): Promise<string> {
    return firstValueFrom(this.http.get(`${BASE}/citas/${id}/ics`, { responseType: 'text' }));
  }

  /** Patients of the clinic by name, for the booking (staff). */
  searchPatients(text: string): Promise<PacienteResumen[]> {
    return firstValueFrom(this.http.get<PacienteResumen[]>(`${BASE}/pacientes`, { params: params({ q: text.trim() }) }));
  }

  patient(id: string): Promise<PacienteResumen> {
    return firstValueFrom(this.http.get<PacienteResumen>(`${BASE}/pacientes/${id}`));
  }

  /** A guardian's own patients, in every clinic. */
  myPatients(): Promise<PacienteResumen[]> {
    return firstValueFrom(this.http.get<PacienteResumen[]>(`${BASE}/me/pacientes`));
  }

  services(): Promise<Servicio[]> {
    return firstValueFrom(this.http.get<Servicio[]>(`${BASE}/servicios`));
  }

  staff(): Promise<Profesional[]> {
    return firstValueFrom(this.http.get<Profesional[]>(`${BASE}/personal`));
  }
}

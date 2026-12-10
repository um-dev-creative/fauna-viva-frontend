import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '@env/environment';
import {
  Alerta,
  ApoderadoResumen,
  CambiarPaciente,
  Especie,
  FiltroPacientes,
  FotoUrl,
  ItemCatalogo,
  Paciente,
  PacientePropio,
  RegistrarPaciente,
  TipoAlerta,
  Vinculo,
} from './models/paciente.model';

const BASE = environment.apiBaseUrl;

/** The `ETag` of an entity is its version between quotes: `If-Match` of every change. */
export const etagOf = (version: number): string => `"${version}"`;

const withIfMatch = (version: number): { headers: HttpHeaders } => ({
  headers: new HttpHeaders({ 'If-Match': etagOf(version) }),
});

const params = (values: Record<string, string | undefined | null>): HttpParams =>
  Object.entries(values).reduce(
    (acc, [key, value]) => (value === undefined || value === null || value.trim() === '' ? acc : acc.set(key, value.trim())),
    new HttpParams(),
  );

/** The calls of the patient screens. The clinic travels in `X-Clinic-Id` (interceptor); the API decides who may do what. */
@Injectable({ providedIn: 'root' })
export class PacientesService {
  private readonly http = inject(HttpClient);

  search(filter: FiltroPacientes): Promise<Paciente[]> {
    return firstValueFrom(
      this.http.get<Paciente[]>(`${BASE}/pacientes`, {
        params: params({ q: filter.q, chip: filter.chip, apoderado: filter.apoderado, estado: filter.estado }),
      }),
    );
  }

  get(id: string): Promise<Paciente> {
    return firstValueFrom(this.http.get<Paciente>(`${BASE}/pacientes/${id}`));
  }

  register(body: RegistrarPaciente): Promise<Paciente> {
    return firstValueFrom(this.http.post<Paciente>(`${BASE}/pacientes`, body));
  }

  update(id: string, version: number, body: CambiarPaciente): Promise<Paciente> {
    return firstValueFrom(this.http.patch<Paciente>(`${BASE}/pacientes/${id}`, body, withIfMatch(version)));
  }

  addAlert(id: string, tipo: TipoAlerta, descripcion: string): Promise<Alerta> {
    return firstValueFrom(this.http.post<Alerta>(`${BASE}/pacientes/${id}/alertas`, { tipo, descripcion }));
  }

  switchOffAlert(id: string, alert: Alerta): Promise<Alerta> {
    return firstValueFrom(
      this.http.patch<Alerta>(`${BASE}/pacientes/${id}/alertas/${alert.id}`, { activa: false }, withIfMatch(alert.version)),
    );
  }

  guardians(id: string): Promise<Vinculo[]> {
    return firstValueFrom(this.http.get<Vinculo[]>(`${BASE}/pacientes/${id}/apoderados`));
  }

  searchGuardians(text: string): Promise<ApoderadoResumen[]> {
    return firstValueFrom(this.http.get<ApoderadoResumen[]>(`${BASE}/apoderados`, { params: params({ q: text }) }));
  }

  species(): Promise<Especie[]> {
    return firstValueFrom(this.http.get<Especie[]>(`${BASE}/especies`));
  }

  breeds(especieId: string): Promise<ItemCatalogo[]> {
    return firstValueFrom(this.http.get<ItemCatalogo[]>(`${BASE}/catalogos/RAZA`, { params: params({ especieId }) }));
  }

  photo(id: string): Promise<FotoUrl> {
    return firstValueFrom(this.http.get<FotoUrl>(`${BASE}/pacientes/${id}/foto`));
  }

  /** Asks for a signed address and sends the file straight to the store: it never goes through the portal's server. */
  async uploadPhoto(id: string, file: File): Promise<void> {
    const target = await firstValueFrom(this.http.post<FotoUrl>(`${BASE}/pacientes/${id}/foto`, { contentType: file.type }));
    await this.put(target.url, file);
  }

  /** The only call that leaves the API: a plain `PUT` with the type the address was signed for. */
  protected async put(url: string, file: File): Promise<void> {
    const response = await fetch(url, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    if (!response.ok) throw new Error(`The store refused the photo (${response.status})`);
  }

  mine(): Promise<PacientePropio[]> {
    return firstValueFrom(this.http.get<PacientePropio[]>(`${BASE}/me/pacientes`));
  }

  myPatient(id: string): Promise<PacientePropio> {
    return firstValueFrom(this.http.get<PacientePropio>(`${BASE}/me/pacientes/${id}`));
  }
}

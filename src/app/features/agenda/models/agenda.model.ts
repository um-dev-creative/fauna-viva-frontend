export type EstadoCita =
  | 'SOLICITADA'
  | 'CONFIRMADA'
  | 'EN_SALA_ESPERA'
  | 'EN_ATENCION'
  | 'ATENDIDA'
  | 'CANCELADA'
  | 'INASISTENCIA';

export const ESTADOS_CITA: readonly EstadoCita[] = [
  'SOLICITADA',
  'CONFIRMADA',
  'EN_SALA_ESPERA',
  'EN_ATENCION',
  'ATENDIDA',
  'CANCELADA',
  'INASISTENCIA',
];

/** An appointment: `GET /api/v1/calendario`, `/citas`, `/citas/{id}` and `/me/citas`. Times are instants (UTC). */
export interface Cita {
  id: string;
  sedeId: string;
  pacienteId: string;
  servicioId: string;
  profesionalId: string;
  recursoId?: string;
  inicio: string;
  fin: string;
  estado: EstadoCita;
  motivo?: string;
  via: string;
  version: number;
}

/** A free slot offered by `GET /api/v1/disponibilidad`. */
export interface Cupo {
  profesionalId: string;
  sedeId: string;
  desde: string;
  hasta: string;
  recursoId?: string;
}

export interface ReservarCita {
  sedeId: string;
  servicioId: string;
  pacienteId: string;
  profesionalId: string;
  inicio: string;
  motivo?: string | null;
}

export interface ReglasCita {
  plazoCancelacionHoras: number;
  plazoReprogramacionHoras: number;
  confirmacionAutomatica: boolean;
  textoCancelacion?: string;
}

/** One line of the history of an appointment: `GET /api/v1/citas/{id}/historial`. */
export interface EventoCita {
  accion: string;
  deEstado?: EstadoCita;
  aEstado: EstadoCita;
  motivo?: string;
  inicioAnterior?: string;
  inicioNuevo?: string;
  por: string;
  en: string;
}

export interface Servicio {
  id: string;
  nombre: string;
  duracionMinutos: number;
  activo: boolean;
}

/** The staff of a clinic: `GET /api/v1/personal` (only what the agenda needs). */
export interface Profesional {
  id: string;
  nombre: string;
  roles: string[];
  estado: string;
  sedes: string[];
}

export interface FiltroCalendario {
  desde: string;
  hasta: string;
  sedeId?: string;
  profesional?: string;
  servicioId?: string;
}

/** What the agenda needs of a patient (`/pacientes` and `/me/pacientes` answer more; `clinicaId` only in the second). */
export interface PacienteResumen {
  id: string;
  nombre: string;
  clinicaId?: string;
  clinica?: string;
}

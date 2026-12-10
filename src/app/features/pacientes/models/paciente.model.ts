export type Sexo = 'MACHO' | 'HEMBRA' | 'DESCONOCIDO';
export type Esterilizacion = 'SI' | 'NO' | 'DESCONOCIDO';
export type EstadoPaciente = 'ACTIVO' | 'PROVISIONAL' | 'FALLECIDO' | 'TRASLADADO';
export type TipoAlerta = 'ALERGIA' | 'CONDICION_CRONICA' | 'AGRESIVIDAD' | 'OTRA';

export const SEXOS: readonly Sexo[] = ['MACHO', 'HEMBRA', 'DESCONOCIDO'];
export const ESTERILIZACIONES: readonly Esterilizacion[] = ['SI', 'NO', 'DESCONOCIDO'];
export const ESTADOS: readonly EstadoPaciente[] = ['ACTIVO', 'PROVISIONAL', 'FALLECIDO', 'TRASLADADO'];
export const TIPOS_ALERTA: readonly TipoAlerta[] = ['ALERGIA', 'CONDICION_CRONICA', 'AGRESIVIDAD', 'OTRA'];

export interface Alerta {
  id: string;
  tipo: TipoAlerta;
  descripcion: string;
  activa: boolean;
  version: number;
}

export interface Edad {
  meses: number;
  /** There is no birth date: the age is the estimate plus the time since it was made. */
  estimada: boolean;
}

/** A patient of the active clinic: `GET /api/v1/pacientes/{id}` (the search answers the same shape). */
export interface Paciente {
  id: string;
  nombre: string;
  especieId: string;
  razaId?: string;
  sexo?: Sexo;
  nacimiento?: string;
  edad?: Edad;
  color?: string;
  pesoKg?: number;
  chip?: string;
  esterilizado?: Esterilizacion;
  tieneFoto: boolean;
  estado: EstadoPaciente;
  version: number;
  alertas: Alerta[];
  apoderadoPrincipal?: { id: string; nombre: string };
}

/** What the staff types to register a patient: `POST /api/v1/pacientes`. */
export interface RegistrarPaciente {
  nombre: string;
  especieId: string;
  apoderadoId: string;
  razaId?: string | null;
  sexo?: Sexo | null;
  nacimiento?: string | null;
  edadEstimadaMeses?: number | null;
  color?: string | null;
  pesoKg?: number | null;
  chip?: string | null;
  esterilizado?: Esterilizacion | null;
  confirmarDuplicado?: boolean;
}

/** What may be corrected afterwards: `PATCH /api/v1/pacientes/{id}` (the species and the guardian cannot change). */
export type CambiarPaciente = Partial<Omit<RegistrarPaciente, 'especieId' | 'apoderadoId'>> & {
  estado?: EstadoPaciente;
};

/** A candidate of the `409` answer of a possible duplicate. */
export interface Duplicado {
  id: string;
  nombre: string;
  estado: EstadoPaciente;
}

/** One of my patients, in any clinic: `GET /api/v1/me/pacientes`. */
export interface PacientePropio {
  id: string;
  nombre: string;
  especieId: string;
  nacimiento?: string;
  estado: EstadoPaciente;
  tieneFoto: boolean;
  clinicaId: string;
  clinica: string;
  vinculo: string;
}

export interface Especie {
  id: string;
  nombre: string;
  categoria: 'COMPANIA' | 'EXOTICA' | 'PRODUCCION';
  activa: boolean;
}

export interface ItemCatalogo {
  id: string;
  nombre: string;
  especieId?: string;
  activo: boolean;
}

export interface ApoderadoResumen {
  id: string;
  nombre: string;
  cedula: string;
  telefono?: string;
}

export interface Vinculo {
  id: string;
  apoderadoId: string;
  apoderado: string;
  tipo: string;
  vigente: boolean;
  desde: string;
  hasta?: string;
}

export interface FiltroPacientes {
  q?: string;
  chip?: string;
  apoderado?: string;
  estado?: EstadoPaciente | '';
}

export interface FotoUrl {
  url: string;
  expiraEn: string;
}

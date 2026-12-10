import { Role } from '../../core/clinic/models/clinic.model';

/** Who works in the clinic: they see every patient of it. A guardian only sees their own (`/me/pacientes`). */
export const STAFF: readonly Role[] = ['VETERINARIO', 'TECNICO', 'RECEPCION', 'ADMIN_CLINICA'];
/** Who may register and correct a patient (the API decides in the end). */
export const MAY_WRITE: readonly Role[] = STAFF;
/** Who manages the clinical alerts. */
export const CLINICAL: readonly Role[] = ['VETERINARIO', 'TECNICO', 'ADMIN_CLINICA'];

import { Role } from '../../core/clinic/models/clinic.model';

/** Who works in the clinic. A guardian sees only the appointments of their own patients. */
export const STAFF: readonly Role[] = ['VETERINARIO', 'TECNICO', 'RECEPCION', 'ADMIN_CLINICA'];
/** Front desk: no-shows. */
export const DESK: readonly Role[] = ['RECEPCION', 'ADMIN_CLINICA'];
/** Who finishes an attention. */
export const CLINICAL: readonly Role[] = ['VETERINARIO', 'ADMIN_CLINICA'];

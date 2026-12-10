import { Routes } from '@angular/router';
import { roleGuard } from '../../core/clinic/role.guard';
import { MAY_WRITE } from './permisos';

/** `/pacientes`: the list, the registration and the file of a patient. Registering and correcting need a staff role. */
export const PACIENTES_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./paciente-list.component').then((m) => m.PacienteListComponent),
  },
  {
    path: 'nuevo',
    canActivate: [roleGuard],
    data: { roles: MAY_WRITE },
    loadComponent: () => import('./paciente-form.component').then((m) => m.PacienteFormComponent),
  },
  {
    path: ':id',
    pathMatch: 'full',
    loadComponent: () => import('./paciente-detail.component').then((m) => m.PacienteDetailComponent),
  },
  {
    path: ':id/editar',
    canActivate: [roleGuard],
    data: { roles: MAY_WRITE },
    loadComponent: () => import('./paciente-form.component').then((m) => m.PacienteFormComponent),
  },
];

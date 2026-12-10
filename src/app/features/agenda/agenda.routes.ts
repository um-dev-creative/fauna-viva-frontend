import { Routes } from '@angular/router';

/** `/agenda`: the day or week, the booking and the page of one appointment. */
export const AGENDA_ROUTES: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./agenda.component').then((m) => m.AgendaComponent) },
  { path: 'nueva', loadComponent: () => import('./cita-booking.component').then((m) => m.CitaBookingComponent) },
  { path: ':id', loadComponent: () => import('./cita-detail.component').then((m) => m.CitaDetailComponent) },
];

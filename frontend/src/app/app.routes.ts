import { Routes } from '@angular/router';

import { adminAccountGuard } from './core/guards/admin-account-guard';
import { approvedAccountGuard } from './core/guards/approved-account-guard';
import { institutionAccountGuard } from './core/guards/institution-account-guard';
import { authGuard } from './core/guards/auth-guard';
import { autoLoginGuard } from './core/guards/auto-login-guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { appointmentManagementGuard } from './core/guards/appointment-management-guard';
import { clinicalRecordGuard } from './core/guards/clinical-record-guard';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full',
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
    canActivate: [autoLoginGuard],
  },
  {
    path: '',
    loadComponent: () => import('./pages/layout/layout').then((m) => m.Layout),
    canActivate: [authGuard],
    children: [
      {
        path: 'items',
        loadComponent: () => import('./pages/items/items').then((m) => m.Items),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'items/nuevo',
        loadComponent: () =>
          import('./pages/patient/patient-form-page').then((m) => m.PatientFormPage),
        canActivate: [adminAccountGuard],
        data: { mode: 'create' },
      },
      {
        path: 'items/:id/editar',
        loadComponent: () =>
          import('./pages/patient/patient-form-page').then((m) => m.PatientFormPage),
        canActivate: [adminAccountGuard],
        data: { mode: 'edit' },
      },
      {
        path: 'items/:id',
        loadComponent: () => import('./pages/patient/patient-detail').then((m) => m.PatientDetail),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'pacientes/:id/historial',
        loadComponent: () =>
          import('./pages/clinical-records/clinical-records').then((m) => m.ClinicalRecordsPage),
        canActivate: [clinicalRecordGuard],
      },
      {
        path: 'pacientes/:id/derivar',
        loadComponent: () =>
          import('./pages/referral/referral-form-page').then((m) => m.ReferralFormPage),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'pacientes/:id',
        loadComponent: () => import('./pages/patient/patient-detail').then((m) => m.PatientDetail),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'derivaciones',
        loadComponent: () => import('./pages/referrals/referrals').then((m) => m.Referrals),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'derivaciones/:id',
        loadComponent: () =>
          import('./pages/referral/referral-detail').then((m) => m.ReferralDetail),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'derivaciones/:id/editar',
        loadComponent: () =>
          import('./pages/referral/referral-form-page').then((m) => m.ReferralFormPage),
        canActivate: [approvedAccountGuard],
        data: { mode: 'edit' },
      },
      {
        path: 'centros-derivacion',
        loadComponent: () =>
          import('./pages/referral-centers/referral-centers').then((m) => m.ReferralCenters),
        canActivate: [approvedAccountGuard],
      },
      {
        path: 'usuarios',
        loadComponent: () => import('./pages/users/users').then((m) => m.Users),
        canActivate: [adminAccountGuard],
      },
      {
        path: 'institucion',
        loadComponent: () =>
          import('./pages/institution/institution').then((m) => m.InstitutionPage),
        canActivate: [adminAccountGuard],
      },
      {
        path: 'turnos',
        loadComponent: () =>
          import('./pages/appointments/appointments').then((m) => m.AppointmentsPage),
        canActivate: [institutionAccountGuard],
      },
      {
        path: 'turnos/nuevo',
        loadComponent: () =>
          import('./pages/appointment/appointment-form-page').then((m) => m.AppointmentFormPage),
        canActivate: [institutionAccountGuard, appointmentManagementGuard],
      },
      {
        path: 'turnos/buscar',
        loadComponent: () =>
          import('./pages/appointment/appointment-search-page').then(
            (m) => m.AppointmentSearchPage,
          ),
        canActivate: [institutionAccountGuard, appointmentManagementGuard],
      },
      {
        path: 'turnos/:id/reprogramar',
        loadComponent: () =>
          import('./pages/appointment/appointment-reschedule-page').then(
            (m) => m.AppointmentReschedulePage,
          ),
        canActivate: [institutionAccountGuard, appointmentManagementGuard],
      },
      {
        path: 'turnos/:id',
        loadComponent: () =>
          import('./pages/appointment/appointment-detail').then((m) => m.AppointmentDetail),
        canActivate: [institutionAccountGuard],
      },
      {
        path: 'profesionales',
        loadComponent: () =>
          import('./pages/professionals/professionals').then((m) => m.Professionals),
        canActivate: [institutionAccountGuard],
      },
      {
        path: 'profesionales/nuevo',
        loadComponent: () =>
          import('./pages/professional/professional-form-page').then((m) => m.ProfessionalFormPage),
        canActivate: [adminAccountGuard, institutionAccountGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { mode: 'create' },
      },
      {
        path: 'profesionales/:id/editar',
        loadComponent: () =>
          import('./pages/professional/professional-form-page').then((m) => m.ProfessionalFormPage),
        canActivate: [adminAccountGuard, institutionAccountGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { mode: 'edit' },
      },
      {
        path: 'profesionales/:id',
        loadComponent: () =>
          import('./pages/professional/professional-detail').then((m) => m.ProfessionalDetail),
        canActivate: [institutionAccountGuard],
      },
      {
        path: 'cuenta-estado',
        loadComponent: () =>
          import('./pages/account-status/account-status').then((m) => m.AccountStatus),
      },
      {
        path: 'configuracion',
        loadComponent: () => import('./pages/settings/settings').then((m) => m.Settings),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'login',
  },
];

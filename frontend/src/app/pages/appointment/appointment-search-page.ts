import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject, combineLatest, of } from 'rxjs';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from 'rxjs/operators';

import { collectEligibleDays } from '../../core/appointment-day-discovery';
import {
  APPOINTMENT_CALENDAR_FETCH_DAYS,
  APPOINTMENT_LOOKAHEAD_DAYS,
} from '../../core/appointment-lookahead';
import { listAllProfessionals } from '../../core/professional-page-loader';
import {
  loadAppointmentsByProfessional,
  mergeAppointmentsByProfessional,
} from '../../core/appointment-range-loader';
import {
  addDaysYmd,
  addMinutesToIso,
  formatAppointmentDayLabel,
  formatYmd,
  inclusiveDayCount,
  localIsoFromDateAndTime,
} from '../../core/appointment-date';
import { professionalAppointmentDurationMinutes } from '../../core/professional-appointment-duration';
import { titledFullName } from '../../core/professional-display';
import { httpErrorMessageKey } from '../../core/http-error-message';
import { patientDisplayName } from '../../core/validators/patient-validators';
import { Appointment } from '../../models/appointment';
import { Patient } from '../../models/patient';
import { Professional } from '../../models/professional';
import { Specialty } from '../../models/specialty';
import { AppointmentService } from '../../services/appointment.service';
import { PatientService } from '../../services/patient.service';
import { ProfessionalService } from '../../services/professional.service';
import { SpecialtyService } from '../../services/specialty.service';
import { AppToastService } from '../../shared/app-toast.service';
import {
  AppointmentDayMatrix,
  AppointmentMatrixPatientSummary,
  AppointmentSlotSelection,
} from '../../shared/appointment-day-matrix';
import { UiState } from '../../shared/ui-state';

@Component({
  selector: 'app-appointment-search-page',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TranslateModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    UiState,
    AppointmentDayMatrix,
  ],
  templateUrl: './appointment-search-page.html',
  styleUrl: './appointment-search-page.css',
})
export class AppointmentSearchPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(FormBuilder);
  private readonly patientService = inject(PatientService);
  private readonly professionalService = inject(ProfessionalService);
  private readonly specialtyService = inject(SpecialtyService);
  private readonly appointmentService = inject(AppointmentService);
  private readonly toast = inject(AppToastService);
  private readonly translate = inject(TranslateService);

  readonly lookaheadDays = APPOINTMENT_LOOKAHEAD_DAYS;

  readonly filtersForm = this.formBuilder.nonNullable.group({
    fromDate: [formatYmd(new Date()), Validators.required],
    specialtyId: ['', Validators.required],
    searchText: [''],
    showFullDays: [false],
  });

  readonly confirmForm = this.formBuilder.nonNullable.group({
    notes: ['', Validators.maxLength(2000)],
  });

  readonly patientSuggestionLimit = 5;
  readonly minPatientQueryLength = 1;

  patient: Patient | null = null;
  patientSuggestions: Patient[] = [];
  patientSearch = '';
  selectedPatient: Patient | null = null;
  showPatientSuggestions = false;
  isSearchingPatients = false;

  professionals: Professional[] = [];
  specialties: Specialty[] = [];
  displayedDays: string[] = [];
  appointmentsByProfessional = new Map<string, Appointment[]>();
  patientSummaries = new Map<string, AppointmentMatrixPatientSummary>();

  selectedSlot: AppointmentSlotSelection | null = null;
  loadedThroughYmd = '';
  canLoadMore = false;

  isLoading = true;
  isLoadingMoreDays = false;
  isSubmitting = false;
  errorMessageKey = '';

  private readonly destroy$ = new Subject<void>();
  private readonly patientQuery$ = new Subject<string>();
  private readonly reload$ = new Subject<void>();
  private preselectedProfessionalId = '';

  ngOnInit(): void {
    const patientId = this.route.snapshot.queryParamMap.get('patientId') ?? '';
    this.preselectedProfessionalId = this.route.snapshot.queryParamMap.get('professionalId') ?? '';

    if (patientId) {
      this.patientService.getPatient(patientId).subscribe({
        next: (patient) => {
          this.patient = patient;
          this.selectedPatient = patient;
        },
        error: () => {
          this.patient = null;
        },
      });
    }

    this.setupPatientLookup();
    this.setupReloadPipeline();

    this.specialtyService.listSpecialties(true).subscribe({
      next: (items) => {
        this.specialties = items;
      },
      error: () => {
        this.specialties = [];
      },
    });

    this.reload$.next();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get needsPatient(): boolean {
    return !this.patient && !this.selectedPatient;
  }

  selectedProfessionalLabel(): string {
    if (!this.selectedSlot) {
      return '';
    }
    const pro = this.professionals.find((item) => item.id === this.selectedSlot?.professionalId);
    return pro ? titledFullName(pro) : '';
  }

  selectedDurationMinutes(): number {
    if (!this.selectedSlot) {
      return 30;
    }
    const pro = this.professionals.find((item) => item.id === this.selectedSlot?.professionalId);
    return pro ? professionalAppointmentDurationMinutes(pro) : 30;
  }

  selectedDayLabel(): string {
    return this.selectedSlot ? formatAppointmentDayLabel(this.selectedSlot.dateYmd) : '';
  }

  onPatientSearchInput(): void {
    this.patientQuery$.next(this.patientSearch.trim());
  }

  selectPatient(patient: Patient): void {
    this.selectedPatient = patient;
    this.patient = patient;
    this.patientSearch = patient.documentNumber;
    this.showPatientSuggestions = false;
  }

  onSlotSelected(selection: AppointmentSlotSelection): void {
    this.selectedSlot = selection;
  }

  onFiltersChange(): void {
    this.selectedSlot = null;
    this.reload$.next();
  }

  onShowFullDaysChange(): void {
    this.selectedSlot = null;
    this.refreshDisplayedDays(true);
  }

  loadMoreDays(): void {
    const fromYmd = this.filtersForm.controls.fromDate.value;
    const horizonEnd = this.horizonEndYmd(fromYmd);
    if (this.isLoadingMoreDays || !this.loadedThroughYmd || this.loadedThroughYmd >= horizonEnd) {
      return;
    }

    const professionalIds = this.professionals.map((item) => item.id);
    if (professionalIds.length === 0) {
      return;
    }

    const chunkStart = addDaysYmd(this.loadedThroughYmd, 1);
    let chunkEnd = addDaysYmd(this.loadedThroughYmd, APPOINTMENT_CALENDAR_FETCH_DAYS);
    if (chunkEnd > horizonEnd) {
      chunkEnd = horizonEnd;
    }

    this.isLoadingMoreDays = true;
    const chunkDays = inclusiveDayCount(chunkStart, chunkEnd);

    loadAppointmentsByProfessional(
      this.appointmentService,
      professionalIds,
      chunkStart,
      chunkDays,
    ).subscribe({
      next: (chunkMap) => {
        this.appointmentsByProfessional = mergeAppointmentsByProfessional(
          this.appointmentsByProfessional,
          chunkMap,
        );
        this.loadedThroughYmd = chunkEnd;

        const slice = collectEligibleDays({
          fromYmd: chunkStart,
          professionals: this.professionals,
          appointmentsByProfessional: this.appointmentsByProfessional,
          showFullDays: this.filtersForm.controls.showFullDays.value,
          maxCalendarDays: chunkDays,
          maxEligibleDays: Number.MAX_SAFE_INTEGER,
        });
        this.displayedDays = [...this.displayedDays, ...slice.days];
        this.updateCanLoadMore(fromYmd);
        this.loadPatientSummaries(this.appointmentsByProfessional);
        this.isLoadingMoreDays = false;
      },
      error: (error: HttpErrorResponse) => {
        this.isLoadingMoreDays = false;
        this.toast.show(this.translate.instant(httpErrorMessageKey(error, 'appointments')), 'err');
      },
    });
  }

  submit(): void {
    const patientId = this.patient?.id ?? this.selectedPatient?.id;
    if (!patientId || !this.selectedSlot) {
      this.toast.show(this.translate.instant('APPOINTMENTS.PICK_AVAILABLE_SLOT'), 'err');
      return;
    }

    const professional = this.professionals.find(
      (item) => item.id === this.selectedSlot?.professionalId,
    );
    if (!professional) {
      return;
    }

    const duration = professionalAppointmentDurationMinutes(professional);
    const startsAt = localIsoFromDateAndTime(
      this.selectedSlot.dateYmd,
      this.selectedSlot.startTime,
    );
    const endsAt = addMinutesToIso(startsAt, duration);
    const notes = this.confirmForm.controls.notes.value.trim();
    const specialtyId = this.filtersForm.controls.specialtyId.value;
    if (!specialtyId || !professional.specialtyIds.includes(specialtyId)) {
      this.toast.show(this.translate.instant('APPOINTMENTS.SPECIALTY_REQUIRED'), 'err');
      return;
    }

    this.isSubmitting = true;
    this.appointmentService
      .create({
        professionalId: professional.id,
        specialtyId,
        patientId,
        startsAt,
        endsAt,
        reason: null,
        notes: notes || null,
      })
      .subscribe({
        next: (created) => {
          this.isSubmitting = false;
          this.toast.show(this.translate.instant('APPOINTMENTS.CREATED_SUCCESS'), 'ok');
          this.router.navigate(['/turnos', created.id]);
        },
        error: (error: HttpErrorResponse) => {
          this.isSubmitting = false;
          this.toast.show(
            this.translate.instant(httpErrorMessageKey(error, 'appointmentsCreate')),
            'err',
          );
        },
      });
  }

  private setupReloadPipeline(): void {
    const filterChanges$ = this.filtersForm.valueChanges.pipe(
      startWith(this.filtersForm.getRawValue()),
      debounceTime(300),
      distinctUntilChanged(
        (left, right) =>
          left.fromDate === right.fromDate &&
          left.specialtyId === right.specialtyId &&
          left.searchText === right.searchText &&
          left.showFullDays === right.showFullDays,
      ),
    );

    combineLatest([filterChanges$, this.reload$.pipe(startWith(null))])
      .pipe(
        tap(() => {
          this.isLoading = true;
          this.errorMessageKey = '';
        }),
        switchMap(([filters]) => {
          const params = {
            active: true,
            ...(filters.specialtyId ? { specialtyId: filters.specialtyId } : {}),
            ...(filters.searchText?.trim() ? { q: filters.searchText.trim() } : {}),
          };

          return listAllProfessionals(this.professionalService, params).pipe(
            switchMap((professionals) => {
              let items = professionals;
              let specialtyId = filters.specialtyId ?? '';
              if (!specialtyId && items.length > 0) {
                const preselected = items.find(
                  (item) => item.id === this.preselectedProfessionalId,
                );
                const representedIds = new Set(items.flatMap((item) => item.specialtyIds));
                specialtyId =
                  preselected?.specialtyIds[0] ??
                  this.specialties.find((item) => representedIds.has(item.id))?.id ??
                  items.find((item) => item.specialtyIds.length > 0)?.specialtyIds[0] ??
                  '';

                if (specialtyId) {
                  this.filtersForm.patchValue({ specialtyId }, { emitEvent: false });
                  items = items.filter((item) => item.specialtyIds.includes(specialtyId));
                }
              }
              if (this.preselectedProfessionalId) {
                const match = items.find((item) => item.id === this.preselectedProfessionalId);
                if (match) {
                  items = [match];
                }
              }
              this.professionals = items;
              const ids = items.map((item) => item.id);
              if (ids.length === 0) {
                this.loadedThroughYmd = '';
                return of(new Map<string, Appointment[]>());
              }
              const fromYmd = filters.fromDate ?? formatYmd(new Date());
              const horizonEnd = this.horizonEndYmd(fromYmd);
              let throughYmd = addDaysYmd(fromYmd, APPOINTMENT_CALENDAR_FETCH_DAYS - 1);
              if (throughYmd > horizonEnd) {
                throughYmd = horizonEnd;
              }
              this.loadedThroughYmd = throughYmd;

              const initialDays = inclusiveDayCount(fromYmd, throughYmd);
              return loadAppointmentsByProfessional(
                this.appointmentService,
                ids,
                fromYmd,
                initialDays,
              );
            }),
            catchError((error: HttpErrorResponse) => {
              this.errorMessageKey = httpErrorMessageKey(error, 'appointments');
              return of(new Map<string, Appointment[]>());
            }),
          );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((mapByPro) => {
        this.appointmentsByProfessional = mapByPro;
        this.refreshDisplayedDays(true);
        this.isLoading = false;
        this.loadPatientSummaries(mapByPro);
      });
  }

  private refreshDisplayedDays(reset: boolean): void {
    const fromYmd = this.filtersForm.controls.fromDate.value;
    const showFullDays = this.filtersForm.controls.showFullDays.value;

    if (reset) {
      if (!this.loadedThroughYmd || this.professionals.length === 0) {
        this.displayedDays = [];
      } else {
        const spanDays = inclusiveDayCount(fromYmd, this.loadedThroughYmd);
        const initial = collectEligibleDays({
          fromYmd,
          professionals: this.professionals,
          appointmentsByProfessional: this.appointmentsByProfessional,
          showFullDays,
          maxCalendarDays: spanDays,
          maxEligibleDays: Number.MAX_SAFE_INTEGER,
        });
        this.displayedDays = initial.days;
      }
    }

    this.updateCanLoadMore(fromYmd);
  }

  private horizonEndYmd(fromYmd: string): string {
    return addDaysYmd(fromYmd, APPOINTMENT_LOOKAHEAD_DAYS - 1);
  }

  private updateCanLoadMore(fromYmd: string): void {
    this.canLoadMore =
      this.professionals.length > 0 &&
      Boolean(this.loadedThroughYmd) &&
      this.loadedThroughYmd < this.horizonEndYmd(fromYmd);
  }

  private loadPatientSummaries(mapByPro: Map<string, Appointment[]>): void {
    const visibleDays = new Set(this.displayedDays);
    const ids = new Set<string>();

    for (const appointments of mapByPro.values()) {
      for (const item of appointments) {
        if (visibleDays.has(item.date)) {
          ids.add(item.patientId);
        }
      }
    }

    const next = new Map(this.patientSummaries);
    const missing = [...ids].filter((id) => !next.has(id));

    if (missing.length === 0) {
      return;
    }

    this.patientService
      .getPatientsByIds(missing)
      .pipe(takeUntil(this.destroy$))
      .subscribe((patients) => {
        const updated = new Map(this.patientSummaries);
        for (const [id, patient] of patients) {
          updated.set(id, {
            displayName: patientDisplayName(patient.fullName, patient.lastName),
            documentNumber: patient.documentNumber,
          });
        }
        this.patientSummaries = updated;
      });
  }

  private setupPatientLookup(): void {
    this.patientQuery$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        tap((query) => {
          this.isSearchingPatients = query.length >= this.minPatientQueryLength;
        }),
        switchMap((query) => {
          if (query.length < this.minPatientQueryLength) {
            this.isSearchingPatients = false;
            return of([] as Patient[]);
          }
          return this.patientService
            .getPatients({
              q: query,
              active: true,
              limit: this.patientSuggestionLimit,
              page: 1,
              sort: 'fullName',
              order: 'asc',
            })
            .pipe(
              map((page) => page.items),
              catchError(() => of([] as Patient[])),
              tap(() => (this.isSearchingPatients = false)),
            );
        }),
        takeUntil(this.destroy$),
      )
      .subscribe((items) => {
        this.patientSuggestions = items;
        this.showPatientSuggestions = items.length > 0;
      });
  }
}

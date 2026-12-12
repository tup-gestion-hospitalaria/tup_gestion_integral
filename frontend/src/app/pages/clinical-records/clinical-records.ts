import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { ClinicalRecord, ClinicalRecordType } from '../../models/clinical-record';
import { Patient } from '../../models/patient';
import { ClinicalRecordService } from '../../services/clinical-record.service';
import { PatientService } from '../../services/patient.service';

@Component({
  selector: 'app-clinical-records',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, TranslateModule, MatButtonModule],
  templateUrl: './clinical-records.html',
  styleUrl: './clinical-records.css',
})
export class ClinicalRecordsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly recordsService = inject(ClinicalRecordService);
  private readonly patientService = inject(PatientService);
  readonly patientId = this.route.snapshot.paramMap.get('id') ?? '';
  patient: Patient | null = null;
  records: ClinicalRecord[] = [];
  nextCursor: string | null = null;
  loading = true;
  saving = false;
  error = '';
  form = new FormGroup({
    type: new FormControl<ClinicalRecordType>('attention', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    content: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(10000)],
    }),
    appointmentId: new FormControl(''),
    correctsRecordId: new FormControl(''),
  });
  ngOnInit() {
    this.patientService.getPatient(this.patientId).subscribe({ next: (p) => (this.patient = p) });
    this.load();
  }
  load(cursor?: string) {
    this.loading = true;
    this.recordsService.list(this.patientId, cursor).subscribe({
      next: (page) => {
        this.records = cursor ? [...this.records, ...page.items] : page.items;
        this.nextCursor = page.nextCursor;
        this.loading = false;
      },
      error: (e: HttpErrorResponse) => {
        this.error = e.error?.message ?? 'No se pudo cargar el historial clínico.';
        this.loading = false;
      },
    });
  }
  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving = true;
    const value = this.form.getRawValue();
    this.recordsService
      .create(this.patientId, {
        type: value.type,
        content: value.content,
        appointmentId: value.appointmentId || null,
        correctsRecordId: value.correctsRecordId || null,
      })
      .subscribe({
        next: (record) => {
          this.records = [record, ...this.records];
          this.form.reset({
            type: 'attention',
            content: '',
            appointmentId: '',
            correctsRecordId: '',
          });
          this.saving = false;
        },
        error: (e: HttpErrorResponse) => {
          this.error = e.error?.message ?? 'No se pudo guardar el registro.';
          this.saving = false;
        },
      });
  }
  attach(record: ClinicalRecord, event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.recordsService.upload(this.patientId, record.id, file).subscribe({
      next: (attachment) => (record.attachments = [...record.attachments, attachment]),
      error: (e: HttpErrorResponse) =>
        (this.error = e.error?.message ?? 'No se pudo adjuntar el archivo.'),
    });
  }
  open(record: ClinicalRecord, attachmentId: string, preview: boolean) {
    this.recordsService.download(this.patientId, record.id, attachmentId, preview).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.rel = 'noopener';
        if (preview) anchor.target = '_blank';
        else {
          anchor.download =
            record.attachments.find((x) => x.id === attachmentId)?.fileName ?? 'adjunto';
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        }
        anchor.click();
      },
      error: () => (this.error = 'No se pudo acceder al adjunto.'),
    });
  }
  label(type: ClinicalRecordType) {
    return `CLINICAL.TYPE_${type.toUpperCase()}`;
  }
}

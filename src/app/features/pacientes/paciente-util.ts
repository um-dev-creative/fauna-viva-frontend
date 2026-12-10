import { HttpErrorResponse } from '@angular/common/http';
import { TranslateService } from '@ngx-translate/core';
import { Duplicado, Edad } from './models/paciente.model';

/** A chip has 9 to 15 letters or digits; it may be typed with spaces or hyphens (the API ignores them). */
export const CHIP_PATTERN = /^[A-Za-z0-9]{9,15}$/;

export const cleanChip = (text: string): string => text.replace(/[\s-]/g, '');

/** «2 años y 3 meses», «5 meses»; an estimate says so. */
export function ageText(translate: TranslateService, age: Edad | undefined): string {
  if (!age) return '';
  const years = Math.floor(age.meses / 12);
  const months = age.meses % 12;
  const text =
    years === 0
      ? translate.instant('pacientes.age.months', { n: months })
      : months === 0
        ? translate.instant('pacientes.age.years', { n: years })
        : translate.instant('pacientes.age.yearsMonths', { y: years, m: months });
  return age.estimada ? `${text} ${translate.instant('pacientes.age.estimated')}` : text;
}

/** The text the API wrote for the person (`detail` of its `problem+json`), if there is one. */
export const problemDetail = (error: unknown): string | undefined => {
  if (!(error instanceof HttpErrorResponse)) return undefined;
  const detail = (error.error as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' && detail.trim() !== '' ? detail : undefined;
};

/** The candidates the API lists when a patient looks like one that exists (`409` with `duplicados`). */
export const duplicatesOf = (error: unknown): Duplicado[] | undefined => {
  if (!(error instanceof HttpErrorResponse) || error.status !== 409) return undefined;
  const list = (error.error as { duplicados?: unknown } | null)?.duplicados;
  return Array.isArray(list) ? (list as Duplicado[]) : undefined;
};

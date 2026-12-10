import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { provideTestTranslate } from '../../../testing/translate';
import { CHIP_PATTERN, ageText, cleanChip, duplicatesOf, problemDetail } from './paciente-util';

describe('paciente-util', () => {
  let translate: TranslateService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTestTranslate()] });
    translate = TestBed.inject(TranslateService);
  });

  it('writes the age in years and months, and says when it is an estimate', () => {
    expect(ageText(translate, undefined)).toBe('');
    expect(ageText(translate, { meses: 5, estimada: false })).toBe('5 meses');
    expect(ageText(translate, { meses: 24, estimada: false })).toBe('2 años');
    expect(ageText(translate, { meses: 27, estimada: false })).toBe('2 años y 3 meses');
    expect(ageText(translate, { meses: 14, estimada: true })).toBe('1 años y 2 meses (estimada)');
  });

  it('accepts a chip of 9 to 15 letters or digits once spaces and hyphens are gone', () => {
    expect(cleanChip('985 112-345 678')).toBe('985112345678');
    expect(CHIP_PATTERN.test(cleanChip('985 112-345 678'))).toBeTrue();
    expect(CHIP_PATTERN.test('12345678')).toBeFalse();
    expect(CHIP_PATTERN.test('1234567890123456')).toBeFalse();
    expect(CHIP_PATTERN.test('12345678!')).toBeFalse();
  });

  it('takes the text the API wrote for the person', () => {
    expect(problemDetail(new HttpErrorResponse({ status: 400, error: { detail: 'Falta el nombre' } }))).toBe('Falta el nombre');
    expect(problemDetail(new HttpErrorResponse({ status: 400, error: { detail: '  ' } }))).toBeUndefined();
    expect(problemDetail(new HttpErrorResponse({ status: 400, error: null }))).toBeUndefined();
    expect(problemDetail(new Error('x'))).toBeUndefined();
  });

  it('takes the candidates of a possible duplicate, only from a 409', () => {
    const candidates = [{ id: 'p', nombre: 'Luna', estado: 'ACTIVO' }];
    expect(duplicatesOf(new HttpErrorResponse({ status: 409, error: { duplicados: candidates } }))).toEqual(
      candidates as never,
    );
    expect(duplicatesOf(new HttpErrorResponse({ status: 409, error: { detail: 'x' } }))).toBeUndefined();
    expect(duplicatesOf(new HttpErrorResponse({ status: 400, error: { duplicados: candidates } }))).toBeUndefined();
    expect(duplicatesOf('x')).toBeUndefined();
  });
});

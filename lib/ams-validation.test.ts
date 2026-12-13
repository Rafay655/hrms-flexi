import { describe, expect, it } from 'vitest';
import { validateNumberRange, validateTagFormat, validateWholeNumber } from './ams-validation';

describe('tag format (mirrors the server)', () => {
  it('accepts blank and good formats', () => {
    for (const ok of ['', '   ', '{CAT}-{YEAR}-{SEQ}', 'AST/{CAT}/{SEQ}', 'X-{SEQ}', '{SEQ}', 'IT_{YEAR}.{SEQ}']) expect(validateTagFormat(ok)).toBeUndefined();
  });
  it('needs {SEQ} exactly once', () => {
    expect(validateTagFormat('{CAT}-{YEAR}')).toBe('The tag format must contain {SEQ} exactly once.');
    expect(validateTagFormat('{SEQ}-{SEQ}')).toBe('The tag format must contain {SEQ} exactly once.');
  });
  it('allows {CAT} and {YEAR} at most once', () => {
    expect(validateTagFormat('{CAT}-{CAT}-{SEQ}')).toBe('{CAT} and {YEAR} can each be used at most once.');
    expect(validateTagFormat('{YEAR}-{YEAR}-{SEQ}')).toBe('{CAT} and {YEAR} can each be used at most once.');
  });
  it('rejects characters outside letters, digits and - _ / .', () => {
    expect(validateTagFormat('AST #{SEQ}')).toBe('Only the tokens {CAT}, {YEAR}, {SEQ} and letters, digits, - _ / . are allowed.');
  });
  it('rejects tokens stuck together', () => {
    expect(validateTagFormat('{CAT}{SEQ}')).toBe('Separate the tokens with a character such as "-" so tags stay unambiguous.');
  });
  it('limits the length', () => {
    expect(validateTagFormat('A'.repeat(31) + '{SEQ}')).toBe('The tag format can be at most 30 characters.');
  });
});

describe('numbers', () => {
  it('whole numbers in range, blank allowed unless required', () => {
    expect(validateWholeNumber('', 2, 8, 'Digits')).toBeUndefined();
    expect(validateWholeNumber('', 2, 8, 'Digits', true)).toBe('Digits is required.');
    expect(validateWholeNumber('1', 2, 8, 'Digits')).toBe('Digits must be between 2 and 8.');
    expect(validateWholeNumber('9', 2, 8, 'Digits')).toBe('Digits must be between 2 and 8.');
    expect(validateWholeNumber('2.5', 2, 8, 'Digits')).toBe('Digits must be a whole number.');
    expect(validateWholeNumber('5', 2, 8, 'Digits')).toBeUndefined();
  });
  it('decimal ranges', () => {
    expect(validateNumberRange('', 0, 99.99, 'Residual value')).toBeUndefined();
    expect(validateNumberRange('100', 0, 99.99, 'Residual value')).toBe('Residual value must be between 0 and 99.99.');
    expect(validateNumberRange('-1', 0, 99.99, 'Residual value')).toBe('Residual value must be between 0 and 99.99.');
    expect(validateNumberRange('12.5', 0, 99.99, 'Residual value')).toBeUndefined();
  });
});

/** Client-side mirrors of server rules, so a person is told what is wrong before saving. The server stays the authority. */

/** Same rules, in the same order and words, as UpdateAmsSettingsRequest's asset_tag_format check. Blank is valid (use the standard). */
export function validateTagFormat(value: string): string | undefined {
  const v = value.trim();
  if (v === '') return undefined;
  if (v.length > 30) return 'The tag format can be at most 30 characters.';
  const count = (token: string) => v.split(token).length - 1;
  const rest = v.split('{CAT}').join('').split('{YEAR}').join('').split('{SEQ}').join('');
  if (count('{SEQ}') !== 1) return 'The tag format must contain {SEQ} exactly once.';
  if (count('{CAT}') > 1 || count('{YEAR}') > 1) return '{CAT} and {YEAR} can each be used at most once.';
  if (!/^[A-Za-z0-9\-_/.]*$/.test(rest)) return 'Only the tokens {CAT}, {YEAR}, {SEQ} and letters, digits, - _ / . are allowed.';
  if (/\}\{/.test(v)) return 'Separate the tokens with a character such as "-" so tags stay unambiguous.';
  return undefined;
}

/** A whole number within [min, max]; blank is "not set" and valid unless `required`. */
export function validateWholeNumber(value: string, min: number, max: number, label: string, required = false): string | undefined {
  if (value.trim() === '') return required ? `${label} is required.` : undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) return `${label} must be a whole number.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}.`;
  return undefined;
}

/** A number within [min, max]; blank is "not set". */
export function validateNumberRange(value: string, min: number, max: number, label: string): string | undefined {
  if (value.trim() === '') return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}.`;
  return undefined;
}

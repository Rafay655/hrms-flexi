'use client';

import { cloneElement, isValidElement, type ReactElement } from 'react';
import { Label } from '@/components/ui/label';

/**
 * One form field: label, a clear required/optional marker, the control, a hint, and the error under the control.
 * The control gets its id, `aria-invalid` and `aria-describedby` from here, so screen readers announce the error with the field.
 *
 *   <Field label="Employee" id="employee" required error={errors.employee}><Input .../></Field>
 *
 * Required fields get a red asterisk; optional ones say "(optional)", so nobody has to guess.
 */
export function Field({ label, id, required, optional, error, hint, children, className, manual }: {
  label: string; id: string; required?: boolean; optional?: boolean; error?: string; hint?: string;
  children: ReactElement<{ id?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }>; className?: string;
  /** Set for composite controls (Radix Select) where the id must go on an inner element: spread `fieldAria()` there yourself. */
  manual?: boolean;
}) {
  const aria = fieldAria(id, error, hint);
  const control = !manual && isValidElement(children) ? cloneElement(children, { id, ...aria }) : children;
  return (
    <div className={className ?? 'grid gap-1'}>
      <Label htmlFor={id}>
        {label}
        {required && <span className="ml-0.5 text-red-600" aria-hidden="true">*</span>}
        {required && <span className="sr-only"> (required)</span>}
        {optional && <span className="ml-1 text-xs font-normal text-gray-500">(optional)</span>}
      </Label>
      {control}
      {hint && !error && <p id={`${id}-hint`} className="text-xs text-gray-500">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

/** The id/aria props a control needs so its error and hint are announced with it. Used by `Field`, and by hand on composite controls. */
export function fieldAria(id: string, error?: string, hint?: string) {
  const describedBy = [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean).join(' ') || undefined;
  return { 'aria-invalid': error ? (true as const) : undefined, 'aria-describedby': describedBy };
}

/** One line at the top of a form that explains the asterisk. */
export function RequiredLegend() {
  return <p className="text-xs text-gray-500"><span className="text-red-600" aria-hidden="true">*</span> Required</p>;
}

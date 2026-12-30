/**
 * @fileoverview Shared form behaviour (see docs/features/detail-pages-ui.md "Forms")
 * @description `FORM_MODE` (spread into `useForm`): validate a field when the user
 * leaves it, then on every change once it has an error. `errorList` flattens React
 * Hook Form errors (nested paths like `items.1.quantity`); `focusFirstError` is the
 * `handleSubmit` invalid callback that moves focus to the first problem.
 */
import type { FieldErrors } from 'react-hook-form';

export const FORM_MODE = { mode: 'onTouched', reValidateMode: 'onChange' } as const;

export type FormErrorEntry = { name: string; message: string };

function isFieldError(value: unknown): value is { message?: unknown; type?: unknown } {
  return typeof value === 'object' && value !== null && 'type' in value;
}

function walk(node: unknown, path: string, out: FormErrorEntry[]) {
  if (!node || typeof node !== 'object') return;
  if (isFieldError(node) && typeof node.message === 'string') {
    out.push({ name: path, message: node.message });
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    if (key === 'ref') continue;
    walk(child, path ? `${path}.${key}` : key, out);
  }
}

/** Every error with a message, in `order` (by top-level or full name) then object order. */
export function errorList(errors: FieldErrors, order?: string[]): FormErrorEntry[] {
  const out: FormErrorEntry[] = [];
  walk(errors, '', out);
  if (!order) return out;
  const rank = (name: string) => {
    const i = order.findIndex(o => name === o || name.startsWith(`${o}.`));
    return i === -1 ? order.length : i;
  };
  return out
    .map((e, i) => ({ e, i }))
    .sort((a, b) => rank(a.e.name) - rank(b.e.name) || a.i - b.i)
    .map(x => x.e);
}

/** Open the closed form section (`MoreDetails`) a field sits in; a hidden field can't take focus. */
export function openSectionOf(name: string): void {
  document.getElementsByName(name).forEach(el => {
    for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) {
      d.open = true;
    }
  });
}

/** Empty number box → 0 (`register(name, BLANK_IS_ZERO)`); its placeholder is a grey "0". */
export const BLANK_IS_ZERO = {
  setValueAs: (v: unknown) => (v === '' || v == null || Number.isNaN(Number(v)) ? 0 : Number(v)),
};

/** Focus the first field with an error (use as `handleSubmit(onValid, e => focusFirstError(e, setFocus))`). */
export function focusFirstError(
  errors: FieldErrors,
  // React Hook Form's setFocus is typed per form; any field-name setter fits.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setFocus: (name: any) => void,
  order?: string[]
): void {
  const list = errorList(errors, order);
  list.forEach(e => openSectionOf(e.name));
  if (list[0]) setFocus(list[0].name);
}

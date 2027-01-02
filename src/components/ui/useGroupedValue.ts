/**
 * The text a number box shows while nobody is typing in it: "150000" reads "1,50,000".
 *
 * The input keeps its plain value, so forms, validation and the browser's number box work as
 * before; `Input` lays this text over it. A value can also be set from code without any event
 * (React Hook Form writes `input.value`), so writes to this one element are watched too.
 */
import { startTransition, useLayoutEffect, useState, type RefObject } from 'react';

const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** Indian grouping with the decimals as typed; '' when grouping changes nothing. */
export function groupDigits(raw: string): string {
  const match = /^(-?)(\d{4,15})(\.\d*)?$/.exec(raw);
  return match ? `${match[1]}${whole.format(Number(match[2]))}${match[3] ?? ''}` : '';
}

export function useGroupedValue(ref: RefObject<HTMLInputElement | null>, enabled: boolean): string {
  const [raw, setRaw] = useState('');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const base =
      Object.getOwnPropertyDescriptor(el, 'value') ??
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (!base?.get || !base.set) return;
    const { get, set } = base;
    const sync = () => setRaw(el.value);
    Object.defineProperty(el, 'value', {
      configurable: true,
      enumerable: base.enumerable,
      get() {
        return get.call(el);
      },
      set(next: string) {
        set.call(el, next);
        sync();
      },
    });
    sync();
    // Later than React's own handler: drawing again before it would put the old value back
    const typed = () => startTransition(sync);
    el.addEventListener('input', typed);
    return () => {
      el.removeEventListener('input', typed);
      Object.defineProperty(el, 'value', { ...base, configurable: true });
    };
  }, [ref, enabled]);

  return enabled ? groupDigits(raw) : '';
}

/**
 * The assistant leaves the setup and flies to its button in the app. Asked for on one page and shown
 * on the next, so it is kept here and not in a component.
 */
export type FlightFrom = { x: number; y: number; size: number };

let waiting: FlightFrom | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach(l => l());

export function startFlight(from: FlightFrom): void {
  waiting = from;
  tell();
}

export function endFlight(): void {
  waiting = null;
  tell();
}

export const waitingFlight = (): FlightFrom | null => waiting;

export function onFlight(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

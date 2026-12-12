/**
 * Assistant debug traces (browser console only).
 *
 * Turn on from the devtools console with `bpmAssistantDebug.on()` (kept in localStorage, so it
 * survives reloads). While on, every chat / confirm / button request sends
 * `X-Assistant-Debug: 1`; for a business owner the backend answers with a `debug` trace (system
 * prompt, the messages sent to the model at each step, its replies and tool calls, every tool
 * result, the confirm gate, errors) and it is printed here as a collapsed console group.
 * `bpmAssistantDebug.dump()` prints every trace of this tab as JSON; `copy(bpmAssistantDebug.traces)`
 * puts them on the clipboard. Nothing is shown in the UI.
 */
import type { AssistantDebugTrace, AssistantDebugEvent } from '../types';

export const ASSISTANT_DEBUG_KEY = 'bpm:assistant-debug';
/** Traces kept in memory for `dump()` (oldest dropped first). */
export const MAX_TRACES = 50;

const traces: AssistantDebugTrace[] = [];

/** Whether the debug flag is on (false when storage is unavailable). */
export function isAssistantDebugOn(): boolean {
  try {
    return window.localStorage.getItem(ASSISTANT_DEBUG_KEY) === '1';
  } catch {
    return false;
  }
}

/** Headers for an assistant request: the debug header only while the flag is on. */
export function assistantDebugHeaders(): Record<string, string> {
  return isAssistantDebugOn() ? { 'X-Assistant-Debug': '1' } : {};
}

const STEP_LABEL: Record<AssistantDebugEvent['kind'], string> = {
  system_prompt: 'System prompt',
  model_request: 'Sent to model',
  model_response: 'Model replied',
  tool_result: 'Tool results',
  preflight_refused: 'Refused before confirm',
  confirm_gate: 'Waiting for confirmation',
  error: 'Error',
  step_limit: 'Step limit reached',
};

/** One-line summary of an event for its console group title. */
function eventTitle(e: AssistantDebugEvent): string {
  const step = e.step !== undefined ? ` · step ${e.step}` : '';
  const data = e.data as Record<string, unknown>;
  let detail = '';
  if (e.kind === 'model_response') {
    const calls = (data.toolCalls as Array<{ name: string }> | undefined) ?? [];
    detail = calls.length ? ` → ${calls.map(c => c.name).join(', ')}` : ` (${data.stopReason})`;
  } else if (e.kind === 'tool_result') {
    const results = (data.results as Array<{ name?: string; isError: boolean }> | undefined) ?? [];
    detail = ` ${results.map(r => `${r.name}${r.isError ? ' ✗' : ''}`).join(', ')}`;
  } else if (e.kind === 'model_request') {
    detail = ` (${data.messageCount} messages)`;
  }
  return `+${e.t}ms ${STEP_LABEL[e.kind] ?? e.kind}${step}${detail}`;
}

/** Keep a response's trace (if any) and print it to the console. */
export function logAssistantTrace(data: unknown): void {
  const trace = (data as { debug?: AssistantDebugTrace } | null)?.debug;
  if (!trace) return;
  traces.push(trace);
  if (traces.length > MAX_TRACES) traces.shift();
  const status = (data as { status?: string }).status ?? '';
  console.groupCollapsed(
    `[assistant] ${trace.entry} · ${status} · ${trace.durationMs}ms · ${trace.events.length} events`
  );
  for (const e of trace.events) {
    console.groupCollapsed(eventTitle(e));
    console.log(e.data);
    console.groupEnd();
  }
  console.log('Full trace', trace);
  console.groupEnd();
}

/** The `bpmAssistantDebug` console helper. */
export const assistantDebugConsole = {
  on(): string {
    window.localStorage.setItem(ASSISTANT_DEBUG_KEY, '1');
    return 'Assistant debug traces on (owners only). Send a message to see one.';
  },
  off(): string {
    window.localStorage.removeItem(ASSISTANT_DEBUG_KEY);
    return 'Assistant debug traces off.';
  },
  get enabled(): boolean {
    return isAssistantDebugOn();
  },
  /** Traces of this tab, oldest first. */
  get traces(): AssistantDebugTrace[] {
    return [...traces];
  },
  /** Print every trace of this tab as JSON (to copy into a bug report). */
  dump(): string {
    const json = JSON.stringify(traces, null, 2);
    console.log(json);
    return `${traces.length} trace(s) printed above.`;
  },
  clear(): string {
    traces.length = 0;
    return 'Assistant debug traces cleared.';
  },
};

declare global {
  interface Window {
    bpmAssistantDebug?: typeof assistantDebugConsole;
  }
}

/** Put the helper on `window` so it can be used from the devtools console. */
export function installAssistantDebug(): void {
  window.bpmAssistantDebug = assistantDebugConsole;
}

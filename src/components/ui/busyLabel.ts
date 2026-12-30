import type { ReactNode } from 'react';

/** What a button is doing, from the first word of its label. */
const DOING: Record<string, string> = {
  accept: 'Accepting…',
  add: 'Adding…',
  cancel: 'Cancelling…',
  change: 'Changing…',
  close: 'Closing…',
  confirm: 'Confirming…',
  continue: 'Opening…',
  copy: 'Copying…',
  create: 'Creating…',
  decline: 'Declining…',
  delete: 'Deleting…',
  download: 'Preparing…',
  extend: 'Extending…',
  fetch: 'Fetching…',
  generate: 'Generating…',
  import: 'Importing…',
  issue: 'Issuing…',
  log: 'Logging out…',
  mark: 'Updating…',
  preview: 'Loading…',
  record: 'Saving…',
  refresh: 'Refreshing…',
  remove: 'Removing…',
  reopen: 'Reopening…',
  resend: 'Sending…',
  revoke: 'Revoking…',
  save: 'Saving…',
  scan: 'Scanning…',
  send: 'Sending…',
  sign: 'Signing in…',
  skip: 'Skipping…',
  stop: 'Stopping…',
  undo: 'Undoing…',
  update: 'Updating…',
};

function textOf(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return Array.isArray(node) ? node.map(textOf).join('') : '';
}

/** "Save party" → "Saving…"; a label that already says so stays; an unknown verb shows no text. */
export function busyLabel(label: ReactNode): string | null {
  const text = textOf(label).trim();
  if (text.endsWith('…')) return text;
  return DOING[text.split(/\s/)[0].toLowerCase()] ?? null;
}

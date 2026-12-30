import { describe, expect, it } from 'vitest';
import { busyLabel } from './busyLabel';

describe('busyLabel', () => {
  it.each([
    ['Save party', 'Saving…'],
    ['Delete', 'Deleting…'],
    [['Generate ', 3, ' ', 'bills'], 'Generating…'],
    ['Signing in…', 'Signing in…'],
    ['Put it back', null],
    [undefined, null],
  ])('%j → %j', (label, text) => expect(busyLabel(label)).toBe(text));
});

import { describe, expect, it } from 'vitest';
import { plainAnswer } from './plainAnswer';

describe('plainAnswer', () => {
  it.each([
    'yes',
    'Yes.',
    'ok, go ahead',
    'Yes please',
    'haan kar do',
    'theek hai',
    'हाँ',
    'save it',
  ])('"%s" is a yes', text => expect(plainAnswer(text)).toBe('yes'));
  it.each(['no', 'No, thanks', 'cancel', 'don’t', 'nahi', 'rehne do', 'नहीं'])(
    '"%s" is a no',
    text => expect(plainAnswer(text)).toBe('no')
  );
  it.each([
    '',
    '...',
    'please',
    'yes but skip 0291',
    'yes cancel it',
    'no, make it UP14',
    'ok what about K S Projects',
    'yesterday',
    'note',
    'yes '.repeat(20),
  ])('"%s" is neither', text => expect(plainAnswer(text)).toBeNull());
});

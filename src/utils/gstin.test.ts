import { describe, expect, it } from 'vitest';
import { readGstin } from './gstin';

describe('readGstin', () => {
  it('reads the state and PAN, whatever the case and spaces', () => {
    expect(readGstin(' 27abcde1234f1z5 ')).toEqual({
      gstin: '27ABCDE1234F1Z5',
      stateCode: '27',
      state: 'Maharashtra',
      pan: 'ABCDE1234F',
    });
  });

  it.each(['', undefined, '27ABCDE1234F1Z', '99ABCDE1234F1Z5', '27ABCDE12345125'])(
    'is null for %j',
    value => expect(readGstin(value)).toBeNull()
  );
});

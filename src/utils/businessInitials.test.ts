import { describe, expect, it } from 'vitest';
import { businessInitials } from './businessInitials';

describe('businessInitials', () => {
  it.each([
    ['Shree Tirupati Scaffolding', 'STS'],
    ['Sharma Tent', 'ST'],
    ['Sharma', 'SH'],
    ['  a  b c d ', 'ABC'],
    ['X', 'X'],
    ['', '?'],
    ['   ', '?'],
  ])('%j → %s', (name, expected) => {
    expect(businessInitials(name)).toBe(expected);
  });
});

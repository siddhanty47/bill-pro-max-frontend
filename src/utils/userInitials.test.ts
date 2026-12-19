import { describe, expect, it } from 'vitest';
import { userInitials } from './userInitials';

describe('userInitials', () => {
  it.each([
    [{ firstName: 'Sid', lastName: 'Yadav' }, 'SY'],
    [{ name: 'sid yadav kumar' }, 'SY'],
    [{ name: 'sid' }, 'S'],
    [{ email: 'x@example.com' }, 'X'],
    [null, '?'],
  ])('%j → %s', (user, expected) => {
    expect(userInitials(user)).toBe(expected);
  });
});

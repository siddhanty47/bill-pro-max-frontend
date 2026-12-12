import { describe, expect, it } from 'vitest';
import { embeddedFrom } from './embed';

describe('embeddedFrom', () => {
  it('is true only with an embed search param', () => {
    expect(embeddedFrom('?embed=1')).toBe(true);
    expect(embeddedFrom('?tab=x&embed')).toBe(true);
    expect(embeddedFrom('?tab=x')).toBe(false);
    expect(embeddedFrom('')).toBe(false);
  });
});

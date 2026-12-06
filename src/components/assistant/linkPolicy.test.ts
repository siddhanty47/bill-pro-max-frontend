import { describe, expect, it } from 'vitest';
import { isDocsUrl, isInAppPath } from './linkPolicy';

describe('linkPolicy', () => {
  it.each([
    ['/bills/b1', true],
    ['/', true],
    ['//evil.com', false],
    ['https://evil.com', false],
    ['bills/b1', false],
    ['javascript:alert(1)', false],
    ['', false],
    [undefined, false],
  ])('isInAppPath(%j) is %s', (to, expected) => {
    expect(isInAppPath(to)).toBe(expected);
  });

  it.each([
    ['https://billpromax.com/docs/payments', true],
    ['https://billpromax.com/docs/', true],
    ['http://billpromax.com/docs/payments', false],
    ['https://billpromax.com.evil.com/docs/', false],
    ['https://billpromax.com/docs.evil.com', false],
    ['/docs/payments', false],
    [undefined, false],
  ])('isDocsUrl(%j) is %s', (url, expected) => {
    expect(isDocsUrl(url)).toBe(expected);
  });
});

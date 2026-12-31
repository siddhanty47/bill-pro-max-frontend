import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string): string => readFileSync(`${process.cwd()}/${file}`, 'utf8');

const headers = (
  JSON.parse(read('vercel.json')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  }
).headers.find(h => h.source === '/(.*)')!.headers;
const policy = headers.find(h => h.key === 'Content-Security-Policy')!.value;

describe('Content-Security-Policy in vercel.json', () => {
  it('allows each inline script of index.html by its hash (update it when the script changes)', () => {
    const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(1);
    for (const [, code] of scripts) {
      const hash = createHash('sha256').update(code).digest('base64');
      expect(policy).toContain(`'sha256-${hash}'`);
    }
  });

  it('never allows other inline scripts, eval or framing by other sites', () => {
    const scriptSrc = policy.split('; ').find(d => d.startsWith('script-src'));
    expect(scriptSrc).not.toMatch(/unsafe/);
    expect(policy).toContain("frame-ancestors 'self'");
  });
});

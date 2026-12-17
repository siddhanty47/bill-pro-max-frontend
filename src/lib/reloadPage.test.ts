import { describe, expect, it, vi } from 'vitest';
import { reloadPage } from './reloadPage';

describe('reloadPage', () => {
  it('reloads the given location', () => {
    const reload = vi.fn();
    reloadPage({ reload });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

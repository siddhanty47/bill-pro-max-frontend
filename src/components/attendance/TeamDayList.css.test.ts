import { describe, expect, it } from 'vitest';
import { readCss } from '../../test/readCss';

/** jsdom has no layout, so the phone row rules are checked in the CSS itself */
describe('team day row on narrow phones', () => {
  it('keeps the mark buttons on the name line', async () => {
    const list = await readCss('src/components/attendance/TeamDayList.module.css');
    expect(list).not.toMatch(/flex-wrap:\s*wrap/);
    expect(list).toMatch(/\.who\s*\{[^}]*flex:\s*1 1 0/);
    const buttons = await readCss('src/components/attendance/MarkButtons.module.css');
    expect(buttons).toMatch(/\.row\s*\{[^}]*flex-shrink:\s*0/);
  });
});

import { describe, expect, it } from 'vitest';
import { registerLinks } from './registerLinks';

describe('registerLinks', () => {
  it('narrows every register to the party, and the site when given', () => {
    const links = registerLinks({ partyId: 'p1', siteCode: 'A' });
    expect(links.map(l => l.type)).toEqual([
      'sales-register',
      'collections-register',
      'challan-register',
      'cartage-summary',
    ]);
    expect(links[0].params).toMatchObject({ partyId: 'p1', siteCode: 'A' });
    expect(links[3].params).toMatchObject({ groupBy: 'site' });
    expect(registerLinks({ partyId: 'p1' })[0].params).not.toHaveProperty('siteCode');
  });
});

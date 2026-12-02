import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { challanApi } from './challanApi';
import { partyApi } from './partyApi';

/** The challan form pre-fills cartage from the agreement in the party list; a saved challan's
 * cartage becomes that default on the server, so the list must refetch after these saves. */
describe('challanApi cartage refresh', () => {
  function setup() {
    const store = setupStore();
    let partyLoads = 0;
    server.use(
      http.get(apiUrl('/businesses/b1/parties'), () => {
        partyLoads += 1;
        return ok([]);
      }),
      http.post(apiUrl('/businesses/b1/challans'), () => ok({ _id: 'c1' })),
      http.patch(apiUrl('/businesses/b1/challans/c1/transportation'), () => ok({ _id: 'c1' }))
    );
    store.dispatch(partyApi.endpoints.getParties.initiate('b1'));
    return { store, loads: () => partyLoads };
  }

  it('refetches the party list after a challan is created', async () => {
    const { store, loads } = setup();
    await expect.poll(loads).toBe(1);
    await store.dispatch(
      challanApi.endpoints.createChallan.initiate({ businessId: 'b1', data: {} as never })
    );
    await expect.poll(loads).toBe(2);
  });

  it('refetches the party list after the transport of a challan is edited', async () => {
    const { store, loads } = setup();
    await expect.poll(loads).toBe(1);
    await store.dispatch(
      challanApi.endpoints.updateChallanTransportation.initiate({
        businessId: 'b1',
        challanId: 'c1',
        data: { cartageCharge: 900 },
      })
    );
    await expect.poll(loads).toBe(2);
  });
});

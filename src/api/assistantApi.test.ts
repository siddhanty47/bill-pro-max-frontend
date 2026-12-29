import { describe, expect, it } from 'vitest';
import { http } from 'msw';
import { server } from '../test/msw/server';
import { apiUrl, ok } from '../test/msw/handlers';
import { setupStore } from '../store';
import { assistantApi } from './assistantApi';
import type { AssistantRunResult } from '../types';

describe('assistantApi', () => {
  it('runAssistantAction posts tool and input and returns displays', async () => {
    const store = setupStore();
    let body: unknown;
    const result: AssistantRunResult = {
      status: 'completed',
      conversationId: 'c1',
      message: 'Done',
      displays: [
        {
          toolCallId: 't1',
          toolName: 'get_bill',
          display: [
            { type: 'stats', items: [{ label: 'Due', value: { kind: 'money', value: 5 } }] },
          ],
        },
      ],
      invalidate: ['Bill'],
    };
    server.use(
      http.post(apiUrl('/businesses/b1/assistant/action'), async ({ request }) => {
        body = await request.json();
        return ok(result);
      })
    );
    const res = await store.dispatch(
      assistantApi.endpoints.runAssistantAction.initiate({
        businessId: 'b1',
        conversationId: 'c1',
        tool: 'get_bill',
        input: { id: 'x' },
      })
    );
    expect(body).toEqual({ client: 2, conversationId: 'c1', tool: 'get_bill', input: { id: 'x' } });
    expect(res).toEqual(expect.objectContaining({ data: result }));
  });

  it('confirm sends overrides', async () => {
    const store = setupStore();
    let body: unknown;
    server.use(
      http.post(apiUrl('/businesses/b1/assistant/confirm'), async ({ request }) => {
        body = await request.json();
        return ok({ status: 'completed', conversationId: 'c1', message: 'ok' });
      })
    );
    await store.dispatch(
      assistantApi.endpoints.confirmAssistantAction.initiate({
        businessId: 'b1',
        conversationId: 'c1',
        approve: true,
        overrides: { t1: { quantity: 3 } },
      })
    );
    expect(body).toEqual({
      client: 2,
      conversationId: 'c1',
      approve: true,
      overrides: { t1: { quantity: 3 } },
    });
  });
});

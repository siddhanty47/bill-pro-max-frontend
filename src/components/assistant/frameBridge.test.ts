import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseFrameMessage, parseParentMessage, postToFrame, postToParent } from './frameBridge';

const own = window.location.origin;
const event = (data: unknown, origin = own, source: MessageEventSource | null = null) =>
  new MessageEvent('message', { data, origin, source });

afterEach(() => vi.restoreAllMocks());

describe('parseParentMessage', () => {
  it('parses navigate', () => {
    expect(
      parseParentMessage(event({ type: 'bpm:navigate', to: '/bills/b1?tab=payments' }))
    ).toEqual({ type: 'bpm:navigate', to: '/bills/b1?tab=payments' });
  });

  it('parses invalidate and business', () => {
    expect(parseParentMessage(event({ type: 'bpm:invalidate', tags: ['Bill'] }))).toEqual({
      type: 'bpm:invalidate',
      tags: ['Bill'],
    });
    expect(parseParentMessage(event({ type: 'bpm:business', businessId: 'biz-2' }))).toEqual({
      type: 'bpm:business',
      businessId: 'biz-2',
    });
  });

  it('ignores foreign origin', () => {
    expect(
      parseParentMessage(event({ type: 'bpm:navigate', to: '/bills' }, 'https://evil.example'))
    ).toBeNull();
  });

  it('ignores malformed payload', () => {
    expect(parseParentMessage(event({ type: 'bpm:navigate', to: 5 }))).toBeNull();
    expect(parseParentMessage(event({ type: 'bpm:navigate', to: '//evil.com' }))).toBeNull();
    expect(parseParentMessage(event({ type: 'bpm:navigate', to: 'https://evil.com' }))).toBeNull();
    expect(parseParentMessage(event({ type: 'bpm:navigate', to: '/\\evil.com' }))).toBeNull();
    expect(parseParentMessage(event({ type: 'bpm:navigate', to: '/bills\nx' }))).toBeNull();
    expect(parseParentMessage(event({ type: 'bpm:unknown' }))).toBeNull();
    expect(parseParentMessage(event('bpm:navigate'))).toBeNull();
    expect(parseParentMessage(event(null))).toBeNull();
  });
});

describe('parseFrameMessage', () => {
  const frame = {} as Window;

  it('parses ready, location and page context from the frame', () => {
    expect(parseFrameMessage(event({ type: 'bpm:ready' }, own, frame), frame)).toEqual({
      type: 'bpm:ready',
    });
    expect(
      parseFrameMessage(event({ type: 'bpm:location', path: '/bills' }, own, frame), frame)
    ).toEqual({ type: 'bpm:location', path: '/bills' });
    const context = { path: '/bills/b1', record: { type: 'bill', id: 'b1', label: 'INV/1' } };
    expect(
      parseFrameMessage(event({ type: 'bpm:pageContext', context }, own, frame), frame)
    ).toEqual({ type: 'bpm:pageContext', context });
    expect(
      parseFrameMessage(event({ type: 'bpm:pageContext', context: null }, own, frame), frame)
    ).toEqual({ type: 'bpm:pageContext', context: null });
  });

  it('parent requires matching source', () => {
    expect(parseFrameMessage(event({ type: 'bpm:ready' }, own, window), frame)).toBeNull();
    expect(parseFrameMessage(event({ type: 'bpm:ready' }, own, frame), null)).toBeNull();
  });

  it('ignores foreign origin and a bad page context', () => {
    expect(
      parseFrameMessage(event({ type: 'bpm:ready' }, 'https://evil.example', frame), frame)
    ).toBeNull();
    expect(
      parseFrameMessage(
        event({ type: 'bpm:pageContext', context: { path: 'https://x' } }, own, frame),
        frame
      )
    ).toBeNull();
  });
});

describe('posting', () => {
  it('postToFrame uses own origin', () => {
    const postMessage = vi.fn();
    postToFrame({ postMessage } as unknown as Window, { type: 'bpm:navigate', to: '/bills' });
    expect(postMessage).toHaveBeenCalledWith({ type: 'bpm:navigate', to: '/bills' }, own);
  });

  it('postToParent posts to the parent with own origin', () => {
    const spy = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
    postToParent({ type: 'bpm:ready' });
    expect(spy).toHaveBeenCalledWith({ type: 'bpm:ready' }, own);
  });
});

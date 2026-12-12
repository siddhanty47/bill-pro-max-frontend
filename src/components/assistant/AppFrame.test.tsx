import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import { createRef } from 'react';
import AppFrame, { type AppFrameHandle } from './AppFrame';
import { renderWithProviders, signedIn } from '../../test/render';
import { setCurrentBusiness } from '../../store/authSlice';

const own = window.location.origin;

function setup(initialPath = '/bills?status=overdue') {
  const ref = createRef<AppFrameHandle>();
  const onLocation = vi.fn();
  const onPageContext = vi.fn();
  const utils = renderWithProviders(
    <AppFrame
      ref={ref}
      initialPath={initialPath}
      onLocation={onLocation}
      onPageContext={onPageContext}
    />,
    { preloadedState: signedIn('biz-1') }
  );
  const iframe = screen.getByTitle('App') as HTMLIFrameElement;
  const frameWin = iframe.contentWindow!;
  const post = vi.spyOn(frameWin, 'postMessage').mockImplementation(() => {});
  const fromFrame = (data: unknown, source: MessageEventSource | null = frameWin) =>
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, origin: own, source }));
    });
  return { ...utils, ref, iframe, post, fromFrame, onLocation, onPageContext };
}

afterEach(() => vi.restoreAllMocks());

describe('AppFrame', () => {
  it('loads the initial path embedded', () => {
    const { iframe } = setup();
    expect(iframe.getAttribute('src')).toBe('/bills?status=overdue&embed=1');
  });

  it('adds embed to a path without a query', () => {
    const { iframe } = setup('/');
    expect(iframe.getAttribute('src')).toBe('/?embed=1');
  });

  it('queues navigate until ready', () => {
    const { ref, post, fromFrame } = setup();
    act(() => ref.current!.navigate('/bills/b1'));
    act(() => ref.current!.invalidate(['Bill']));
    expect(post).not.toHaveBeenCalled();
    fromFrame({ type: 'bpm:ready' });
    expect(post.mock.calls.map(c => c[0])).toEqual([
      { type: 'bpm:navigate', to: '/bills/b1' },
      { type: 'bpm:invalidate', tags: ['Bill'] },
    ]);
    act(() => ref.current!.navigate('/payments'));
    expect(post).toHaveBeenLastCalledWith({ type: 'bpm:navigate', to: '/payments' }, own);
  });

  it('replaces parent URL on location', () => {
    const { fromFrame, onLocation } = setup();
    fromFrame({ type: 'bpm:location', path: '/bills/b1' });
    expect(onLocation).toHaveBeenCalledWith('/bills/b1');
  });

  it('forwards page context', () => {
    const { fromFrame, onPageContext } = setup();
    const context = { path: '/bills/b1', record: { type: 'bill', id: 'b1', label: 'INV/1' } };
    fromFrame({ type: 'bpm:pageContext', context });
    expect(onPageContext).toHaveBeenCalledWith(context);
  });

  it('ignores messages not from its frame', () => {
    const { fromFrame, onLocation } = setup();
    fromFrame({ type: 'bpm:location', path: '/bills/b1' }, window);
    expect(onLocation).not.toHaveBeenCalled();
  });

  it('posts business on switch', () => {
    const { store, post, fromFrame } = setup();
    fromFrame({ type: 'bpm:ready' });
    act(() => {
      store.dispatch(setCurrentBusiness('biz-2'));
    });
    expect(post).toHaveBeenLastCalledWith({ type: 'bpm:business', businessId: 'biz-2' }, own);
  });
});

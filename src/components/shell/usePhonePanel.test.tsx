import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { usePhonePanel } from './usePhonePanel';

type Probe = ReturnType<typeof usePhonePanel> & {
  path: string;
  state: unknown;
  navigate: ReturnType<typeof useNavigate>;
};

function setup(initial: string | string[] = '/bills', initialState?: unknown) {
  const probe = {} as Probe;
  function Spy({ onRender }: { onRender: (p: Probe) => void }) {
    const panel = usePhonePanel();
    const loc = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
      onRender({ ...panel, path: loc.pathname + loc.search, state: loc.state, navigate });
    });
    return null;
  }
  render(
    <MemoryRouter
      initialEntries={
        Array.isArray(initial)
          ? initial
          : [
              {
                pathname: initial.split('?')[0],
                search: initial.includes('?') ? `?${initial.split('?')[1]}` : '',
                state: initialState,
              },
            ]
      }
    >
      <Spy
        onRender={p => {
          Object.assign(probe, p);
        }}
      />
    </MemoryRouter>
  );
  return probe;
}

describe('usePhonePanel', () => {
  it('opens a panel by adding the marker and keeps other params', () => {
    const p = setup('/bills?status=overdue');
    act(() => p.open('search'));
    expect(p.path).toBe('/bills?status=overdue&panel=search');
    expect(p.panel).toBe('search');
  });

  it('closes by going back to the page underneath', async () => {
    const p = setup(['/', '/bills?status=overdue']);
    act(() => p.open('search'));
    act(() => p.close());
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(p.path).toBe('/bills?status=overdue');
    expect(p.panel).toBeNull();
    // The panel entry is gone: one more back leaves the page.
    act(() => p.navigate(-1));
    expect(p.path).toBe('/');
  });

  it('swaps panels in place so one close returns to the page', async () => {
    const p = setup();
    act(() => p.open('menu'));
    act(() => p.open('new'));
    expect(p.panel).toBe('new');
    act(() => p.close());
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(p.path).toBe('/bills');
  });

  it('closes a panel loaded straight from a link without leaving the app', () => {
    const p = setup('/?panel=search');
    expect(p.panel).toBe('search');
    act(() => p.close());
    expect(p.path).toBe('/');
  });

  it('toggles', async () => {
    const p = setup();
    act(() => p.toggle('assistant'));
    expect(p.panel).toBe('assistant');
    act(() => p.toggle('assistant'));
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(p.panel).toBeNull();
  });

  it('navigating from a panel replaces it, so back returns to the page underneath', () => {
    const p = setup();
    act(() => p.open('menu'));
    act(() => p.goFromPanel('/payments'));
    expect(p.path).toBe('/payments');
    act(() => p.navigate(-1));
    expect(p.path).toBe('/bills');
  });

  it('goDeeper keeps the panel, so back returns to it and one close leaves it', async () => {
    const p = setup();
    act(() => p.open('menu'));
    act(() => p.goDeeper('/profile'));
    expect(p.path).toBe('/profile');
    act(() => p.navigate(-1));
    expect(p.path).toBe('/bills?panel=menu');
    act(() => p.close());
    await act(() => new Promise(r => setTimeout(r, 0)));
    expect(p.path).toBe('/bills');
  });

  it('goFromPanel without a pushed panel is a normal push', () => {
    const p = setup('/bills?panel=menu');
    act(() => p.goFromPanel('/payments'));
    act(() => p.navigate(-1));
    expect(p.path).toBe('/bills?panel=menu');
  });

  it('ignores unknown markers', () => {
    expect(setup('/?panel=bogus').panel).toBeNull();
  });

  it('keeps the page history state (e.g. record pager) while a panel is open', () => {
    const p = setup('/bills/b1', { recordNav: { ids: ['b1', 'b2'] } });
    act(() => p.open('business'));
    expect(p.state).toMatchObject({ recordNav: { ids: ['b1', 'b2'] }, panelPushed: true });
  });
});

describe('usePhonePanel in a real browser history', () => {
  function setupBrowser(path: string) {
    window.history.replaceState(null, '', path);
    const probe = {} as Probe;
    function Spy() {
      const panel = usePhonePanel();
      const loc = useLocation();
      const navigate = useNavigate();
      useEffect(() => {
        Object.assign(probe, {
          ...panel,
          path: loc.pathname + loc.search,
          state: loc.state,
          navigate,
        });
      });
      return null;
    }
    render(
      <BrowserRouter>
        <Spy />
      </BrowserRouter>
    );
    return probe;
  }

  afterEach(() => vi.restoreAllMocks());

  it('a link followed from a panel wins over the panel closing', async () => {
    const p = setupBrowser('/bills');
    act(() => p.open('assistant'));
    await waitFor(() => expect(p.path).toBe('/bills?panel=assistant'));
    const go = vi.spyOn(window.history, 'go');
    // Assistant link click: the panel's onClose runs, then the router link pushes.
    act(() => {
      p.close();
      p.navigate('/bills/b1');
    });
    await new Promise(r => setTimeout(r, 30));
    expect(go).not.toHaveBeenCalled();
    expect(p.path).toBe('/bills/b1');
  });

  it('a double close only goes back once', async () => {
    const p = setupBrowser('/bills');
    act(() => p.open('menu'));
    await waitFor(() => expect(p.path).toBe('/bills?panel=menu'));
    const go = vi.spyOn(window.history, 'go');
    act(() => {
      p.close();
      p.close();
    });
    await waitFor(() => expect(p.path).toBe('/bills'));
    await new Promise(r => setTimeout(r, 30));
    expect(go).toHaveBeenCalledTimes(1);
  });
});

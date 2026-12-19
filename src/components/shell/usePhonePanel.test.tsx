import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { act, render } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { usePhonePanel } from './usePhonePanel';

type Probe = ReturnType<typeof usePhonePanel> & {
  path: string;
  navigate: ReturnType<typeof useNavigate>;
};

function setup(initial: string | string[] = '/bills') {
  const probe = {} as Probe;
  function Spy({ onRender }: { onRender: (p: Probe) => void }) {
    const panel = usePhonePanel();
    const loc = useLocation();
    const navigate = useNavigate();
    useEffect(() => {
      onRender({ ...panel, path: loc.pathname + loc.search, navigate });
    });
    return null;
  }
  render(
    <MemoryRouter initialEntries={Array.isArray(initial) ? initial : [initial]}>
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

  it('closes by going back to the page underneath', () => {
    const p = setup(['/', '/bills?status=overdue']);
    act(() => p.open('search'));
    act(() => p.close());
    expect(p.path).toBe('/bills?status=overdue');
    expect(p.panel).toBeNull();
    // The panel entry is gone: one more back leaves the page.
    act(() => p.navigate(-1));
    expect(p.path).toBe('/');
  });

  it('swaps panels in place so one close returns to the page', () => {
    const p = setup();
    act(() => p.open('menu'));
    act(() => p.open('new'));
    expect(p.panel).toBe('new');
    act(() => p.close());
    expect(p.path).toBe('/bills');
  });

  it('closes a panel loaded straight from a link without leaving the app', () => {
    const p = setup('/?panel=search');
    expect(p.panel).toBe('search');
    act(() => p.close());
    expect(p.path).toBe('/');
  });

  it('toggles', () => {
    const p = setup();
    act(() => p.toggle('assistant'));
    expect(p.panel).toBe('assistant');
    act(() => p.toggle('assistant'));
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

  it('goFromPanel without a pushed panel is a normal push', () => {
    const p = setup('/bills?panel=menu');
    act(() => p.goFromPanel('/payments'));
    act(() => p.navigate(-1));
    expect(p.path).toBe('/bills?panel=menu');
  });

  it('ignores unknown markers', () => {
    expect(setup('/?panel=bogus').panel).toBeNull();
  });
});

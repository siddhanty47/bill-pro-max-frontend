import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlideView } from './SlideView';

const counts = { mount: 0, unmount: 0 };
function Probe({ text }: { text: string }) {
  useEffect(() => {
    counts.mount += 1;
    return () => {
      counts.unmount += 1;
    };
  }, []);
  return <p>{text}</p>;
}

function reducedMotion(on: boolean) {
  vi.stubGlobal(
    'matchMedia',
    (q: string) =>
      ({
        matches: on && q.includes('reduce'),
        media: q,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  counts.mount = 0;
  counts.unmount = 0;
});

describe('SlideView', () => {
  it('a key change keeps the old view until its slide ends', () => {
    const { rerender } = render(
      <SlideView viewKey="a" direction="next">
        <p>Alpha</p>
      </SlideView>
    );
    rerender(
      <SlideView viewKey="b" direction="next">
        <p>Beta</p>
      </SlideView>
    );
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    const incoming = screen.getByText('Beta').parentElement!;
    expect(incoming.className).toMatch(/in/);
    expect(incoming.className).toMatch(/next/);
    fireEvent.animationEnd(incoming);
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.getByText('Beta')).toBeInTheDocument();
  });

  it('the outgoing view is not remounted', () => {
    const { rerender } = render(
      <SlideView viewKey="a" direction="prev">
        <Probe text="Alpha" />
      </SlideView>
    );
    rerender(
      <SlideView viewKey="b" direction="prev">
        <p>Beta</p>
      </SlideView>
    );
    expect(counts.mount).toBe(1);
    expect(counts.unmount).toBe(0);
    fireEvent.animationEnd(screen.getByText('Beta').parentElement!);
    expect(counts.unmount).toBe(1);
  });

  it('reduced motion: only the new view, at once', () => {
    reducedMotion(true);
    const { rerender } = render(
      <SlideView viewKey="a" direction="next">
        <p>Alpha</p>
      </SlideView>
    );
    rerender(
      <SlideView viewKey="b" direction="next">
        <p>Beta</p>
      </SlideView>
    );
    expect(screen.queryByText('Alpha')).toBeNull();
    expect(screen.getByText('Beta').parentElement!.className).not.toMatch(/next/);
  });

  it('timeout fallback drops the outgoing view', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <SlideView viewKey="a" direction="next">
        <p>Alpha</p>
      </SlideView>
    );
    rerender(
      <SlideView viewKey="b" direction="next">
        <p>Beta</p>
      </SlideView>
    );
    act(() => {
      vi.advanceTimersByTime(320);
    });
    expect(screen.queryByText('Alpha')).toBeNull();
  });

  it('an animation from inside the view does not end the slide', () => {
    const { rerender } = render(
      <SlideView viewKey="a" direction="next">
        <p>Alpha</p>
      </SlideView>
    );
    rerender(
      <SlideView viewKey="b" direction="next">
        <p>Beta</p>
      </SlideView>
    );
    fireEvent.animationEnd(screen.getByText('Beta'));
    expect(screen.getByText('Alpha')).toBeInTheDocument();
  });
});

describe('setSlideDrag', () => {
  it('offsets the track while dragging and clears at 0', async () => {
    const { setSlideDrag } = await import('./useSwipe');
    let track: HTMLDivElement | null = null;
    render(
      <SlideView viewKey="a" direction="next" dragRef={el => (track = el)}>
        <p>Alpha</p>
      </SlideView>
    );
    setSlideDrag(track, -30);
    expect(track!.style.getPropertyValue('--drag-x')).toBe('-30px');
    expect(track!.hasAttribute('data-drag')).toBe(true);
    setSlideDrag(track, 0);
    expect(track!.hasAttribute('data-drag')).toBe(false);
    setSlideDrag(null, 5);
  });
});

describe('SlideView CSS', () => {
  it('clips sideways but leaves room for focus rings', async () => {
    const { readCss } = await import('../../test/readCss');
    const css = await readCss('src/components/ui/SlideView.module.css');
    expect(css).toMatch(/overflow-clip-margin:/);
  });
});

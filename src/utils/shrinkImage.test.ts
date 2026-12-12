import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEEP_BELOW_BYTES, MAX_SIDE, shrinkImage, shrinkImages } from './shrinkImage';

const big = (name = 'photo.png') =>
  new File([new Uint8Array(KEEP_BELOW_BYTES + 10)], name, { type: 'image/png' });

/** A canvas whose 2D context and toBlob are stubbed (jsdom has neither). */
function stubCanvas(blob: Blob | null, ctx: unknown = { drawImage: vi.fn() }) {
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (b: Blob | null) => void) => cb(blob),
  };
  vi.spyOn(document, 'createElement').mockReturnValue(canvas as unknown as HTMLCanvasElement);
  return canvas;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('shrinkImage', () => {
  it('keeps small files and files the browser cannot decode', async () => {
    const small = new File(['x'], 'a.png', { type: 'image/png' });
    expect(await shrinkImage(small)).toBe(small);
    const file = big();
    expect(await shrinkImage(file)).toBe(file); // jsdom: no createImageBitmap
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => Promise.reject(new Error('bad')))
    );
    expect(await shrinkImage(file)).toBe(file);
  });

  it('scales the longer side to MAX_SIDE and re-encodes as JPEG', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() }))
    );
    const canvas = stubCanvas(new Blob(['small'], { type: 'image/jpeg' }));

    const out = await shrinkImage(big('IMG_1.HEIC.png'));

    expect([canvas.width, canvas.height]).toEqual([MAX_SIDE, 1200]);
    expect(out.name).toBe('IMG_1.HEIC.jpg');
    expect(out.type).toBe('image/jpeg');
  });

  it('keeps the original when encoding fails or does not help', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 800, height: 600, close: vi.fn() }))
    );
    const file = big();
    stubCanvas(null);
    expect(await shrinkImage(file)).toBe(file);
    vi.restoreAllMocks();
    stubCanvas(new Blob([new Uint8Array(KEEP_BELOW_BYTES + 20)]));
    expect(await shrinkImage(file)).toBe(file);
    vi.restoreAllMocks();
    stubCanvas(new Blob(['x']), null);
    expect(await shrinkImage(file)).toBe(file);
  });

  it('shrinks a list in order', async () => {
    const a = new File(['a'], 'a.png');
    const b = new File(['b'], 'b.png');
    expect(await shrinkImages([a, b])).toEqual([a, b]);
  });
});

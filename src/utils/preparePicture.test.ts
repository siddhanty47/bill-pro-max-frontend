import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOGO_SIDE, MAX_BYTES, PHOTO_SIDE, preparePicture } from './preparePicture';
import { imageUrl } from './imageUrl';

const file = new File(['x'], 'My logo.webp', { type: 'image/webp' });
const drawImage = vi.fn();
let size = { w: 0, h: 0 };
let bytes = 100;
let canvas: HTMLCanvasElement;

beforeEach(() => {
  drawImage.mockClear();
  bytes = 100;
  vi.stubGlobal(
    'Image',
    class {
      onload?: () => void;
      onerror?: () => void;
      naturalWidth = size.w;
      naturalHeight = size.h;
      set src(_: string) {
        queueMicrotask(() => (size.w < 0 ? this.onerror?.() : this.onload?.()));
      }
    }
  );
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    fillRect: vi.fn(),
  } as never);
  const createElement = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    const el = createElement(tag);
    if (tag === 'canvas') canvas = el as HTMLCanvasElement;
    return el;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done, type) =>
    done(new Blob([new Uint8Array(bytes)], { type }))
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('preparePicture', () => {
  it('makes a logo a small PNG of the same shape', async () => {
    size = { w: 2400, h: 600 };
    const out = await preparePicture(file, 'logo');
    expect([canvas.width, canvas.height]).toEqual([LOGO_SIDE, LOGO_SIDE / 4]);
    expect(out).toMatchObject({ name: 'logo.png', type: 'image/png' });
  });

  it('keeps a small logo at its size, and gives an SVG without a size one', async () => {
    size = { w: 100, h: 50 };
    await preparePicture(file, 'logo');
    expect([canvas.width, canvas.height]).toEqual([100, 50]);
    size = { w: 0, h: 0 };
    await preparePicture(file, 'logo');
    expect([canvas.width, canvas.height]).toEqual([LOGO_SIDE, LOGO_SIDE]);
  });

  it('cuts a photo square from the middle', async () => {
    size = { w: 400, h: 1000 };
    const out = await preparePicture(file, 'photo');
    expect([canvas.width, canvas.height]).toEqual([PHOTO_SIDE, PHOTO_SIDE]);
    expect(drawImage.mock.calls[0].slice(1, 5)).toEqual([0, 300, 400, 400]);
    expect(out.type).toBe('image/jpeg');
  });

  it('says so when the file is not a picture or stays too big', async () => {
    size = { w: -1, h: -1 };
    await expect(preparePicture(file, 'logo')).rejects.toThrow('not a picture');
    size = { w: 100, h: 100 };
    bytes = MAX_BYTES + 1;
    await expect(preparePicture(file, 'logo')).rejects.toThrow('too big');
  });
});

describe('imageUrl', () => {
  it('points a stored picture at the API and leaves an outside URL alone', () => {
    expect(imageUrl('/images/abc')).toMatch(/\/api\/v1\/images\/abc$/);
    expect(imageUrl('https://cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
    expect(imageUrl(undefined)).toBeUndefined();
  });
});

/**
 * @file preparePicture
 * @description Turns any picture the browser can open into the small file the server takes: a logo
 * as a PNG that keeps its shape and see-through background, a photo as a square JPEG cut from the
 * middle. Always re-encoded, because the PDF maker cannot read every kind of PNG.
 */

/** Longer side of a logo, in px: sharp at the size PDFs print it. */
export const LOGO_SIDE = 480;
export const PHOTO_SIDE = 256;
/** Same limit as the server's */
export const MAX_BYTES = 1024 * 1024;

export type PictureKind = 'logo' | 'photo';

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const done = (settle: () => void) => () => {
      URL.revokeObjectURL(url);
      settle();
    };
    img.onload = done(() => resolve(img));
    img.onerror = done(() => reject(new Error('This file is not a picture. Use a PNG or JPG.')));
    img.src = url;
  });
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.9));

export async function preparePicture(file: File, kind: PictureKind): Promise<File> {
  const img = await load(file);
  // An SVG without a size reports 0
  const w = img.naturalWidth || LOGO_SIDE;
  const h = img.naturalHeight || LOGO_SIDE;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This picture could not be opened.');

  if (kind === 'photo') {
    const side = Math.min(w, h);
    canvas.width = canvas.height = PHOTO_SIDE;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, PHOTO_SIDE, PHOTO_SIDE);
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, PHOTO_SIDE, PHOTO_SIDE);
  } else {
    const scale = Math.min(1, LOGO_SIDE / Math.max(w, h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }

  const type = kind === 'photo' ? 'image/jpeg' : 'image/png';
  const blob = await encode(canvas, type);
  if (!blob || blob.size > MAX_BYTES)
    throw new Error('This picture is too big. Try a smaller one.');
  return new File([blob], kind === 'photo' ? 'photo.jpg' : 'logo.png', { type });
}

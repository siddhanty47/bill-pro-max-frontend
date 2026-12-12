/**
 * @file shrinkImage
 * @description Makes a photo small enough to upload many at once: the longer side at most
 * `MAX_SIDE` px, re-encoded as JPEG. Small files and anything the browser cannot decode are
 * sent as they are.
 */

/** Longer side of a shrunk photo, in px (handwriting stays readable). */
export const MAX_SIDE = 1600;
/** Files up to this size are sent unchanged. */
export const KEEP_BELOW_BYTES = 700 * 1024;
const QUALITY = 0.82;

/** The photo as a JPEG no larger than MAX_SIDE, or the original when it is small or unreadable. */
export async function shrinkImage(file: File): Promise<File> {
  if (file.size <= KEEP_BELOW_BYTES || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY)
    );
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** Shrinks every photo (in parallel), keeping their order. */
export function shrinkImages(files: File[]): Promise<File[]> {
  return Promise.all(files.map(shrinkImage));
}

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

/** The photo as a JPEG with no side over `maxSide`, or the original when it is small or unreadable. */
export async function shrinkImage(file: File, maxSide = MAX_SIDE): Promise<File> {
  if (file.size <= KEEP_BELOW_BYTES || typeof createImageBitmap !== 'function') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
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

/** Photos decoded at once: a full-size phone photo is ~48 MB as a bitmap. */
export const SHRINK_AT_ONCE = 3;

/**
 * Shrinks every photo, a few at a time so a phone doesn't run out of memory, keeping their
 * order. `onProgress` gets the count done after each batch.
 */
export async function shrinkImages(
  files: File[],
  onProgress?: (done: number, total: number) => void
): Promise<File[]> {
  const out: File[] = [];
  for (let i = 0; i < files.length; i += SHRINK_AT_ONCE) {
    out.push(...(await Promise.all(files.slice(i, i + SHRINK_AT_ONCE).map(f => shrinkImage(f)))));
    onProgress?.(out.length, files.length);
  }
  return out;
}

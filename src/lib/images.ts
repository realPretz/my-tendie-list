/** Client-side image processing: EXIF-aware decode, resize, re-encode. */

export const PHOTO_MAX = 1600;
export const LOGO_MAX = 256;

function shortId(): string {
  // Same shape as Android: first 12 chars of a UUID (letters, digits, '-')
  return crypto.randomUUID().slice(0, 12);
}
export const newPhotoName = () => 'photo_' + shortId() + '.jpg';
export const newLogoName = () => 'logo_' + shortId() + '.png';

async function decode(file: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; done: () => void }> {
  // <img> applies EXIF orientation in all modern browsers (image-orientation: from-image is the default),
  // and drawImage() draws it upright too. This path works on iOS Safari, where createImageBitmap options are spotty.
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { src: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close() };
    }
    throw e;
  }
}

export async function resizeImage(file: Blob, maxPx: number, type: 'image/jpeg' | 'image/png', quality = 0.85): Promise<Blob> {
  const { src, w, h, done } = await decode(file);
  try {
    if (!w || !h) throw new Error('Not an image');
    const scale = Math.min(1, maxPx / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, cw, ch);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, type, quality));
    canvas.width = canvas.height = 0; // free memory early on iOS
    if (!blob) throw new Error('Could not encode image');
    return blob;
  } finally {
    done();
  }
}

export const processPhoto = (f: Blob) => resizeImage(f, PHOTO_MAX, 'image/jpeg', 0.85);
export const processLogo = (f: Blob) => resizeImage(f, LOGO_MAX, 'image/png');

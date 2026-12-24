/**
 * Shrinks a photo in the browser before it is uploaded to Supabase storage.
 *
 * - Scales it down so the longest side is at most `maxDimension` px (never upscales).
 * - Re-encodes it as JPEG at `quality` (0.75 by default, never below 0.6).
 * - Keeps the original file if it is not a photo, cannot be decoded,
 *   or if the compressed version would not be smaller.
 */
export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

const MIN_QUALITY = 0.6;
const DEFAULT_QUALITY = 0.75;
const DEFAULT_MAX_DIMENSION = 1920;

// Formats we can safely re-encode as JPEG (GIF/SVG are left untouched)
const COMPRESSIBLE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Respect EXIF orientation so phone photos are not rotated sideways
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall back to an <img> element below
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function compressImage(file: File, options: CompressImageOptions = {}): Promise<File> {
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = Math.min(1, Math.max(MIN_QUALITY, options.quality ?? DEFAULT_QUALITY));

  if (!COMPRESSIBLE_TYPES.includes(file.type.toLowerCase())) {
    return file;
  }

  try {
    const source = await decode(file);
    const srcWidth = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const srcHeight = 'naturalHeight' in source ? source.naturalHeight : source.height;
    if (!srcWidth || !srcHeight) return file;

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
    const width = Math.round(srcWidth * scale);
    const height = Math.round(srcHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // JPEG has no transparency: paint white behind transparent PNGs
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
    if ('close' in source) source.close();

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() });
  } catch (error) {
    console.warn('Image compression failed, uploading original:', error);
    return file;
  }
}

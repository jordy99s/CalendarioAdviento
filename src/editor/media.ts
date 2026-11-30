/**
 * Medios del editor: marcador de exclusión del build y compresión de imágenes en el navegador.
 * El marcador hace que tools/verify-dist.ts falle si este módulo llegara a `dist/`.
 */
export const EDITOR_MARKER = '__ND_EDITOR__';

export const MAX_SIDE = 1600;
export const JPEG_QUALITY = 0.82;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function decode(file: Blob): Promise<{ width: number; height: number; source: CanvasImageSource; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(file);
    return { width: bmp.width, height: bmp.height, source: bmp, release: () => bmp.close?.() };
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('No se pudo leer la imagen'));
    img.src = url;
  });
  return { width: img.naturalWidth, height: img.naturalHeight, source: img, release: () => URL.revokeObjectURL(url) };
}

/**
 * Reduce el lado mayor a 1600 px y recodifica como JPEG (0.82). GIF y SVG pasan sin cambios; si no se
 * puede procesar o el resultado pesa más que el original, devuelve el original.
 */
export async function compressImage(file: File, opts: { maxSize?: number; quality?: number } = {}): Promise<Blob> {
  if (!COMPRESSIBLE.has(file.type)) return file;
  const max = opts.maxSize ?? MAX_SIDE;
  const quality = opts.quality ?? JPEG_QUALITY;
  try {
    const img = await decode(file);
    try {
      const { width, height } = fitWithin(img.width, img.height, max);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.fillStyle = '#ffffff'; // los PNG con transparencia no deben quedar negros en JPEG
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img.source, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (!blob || blob.size > file.size) return file;
      return blob;
    } finally {
      img.release();
    }
  } catch {
    return file;
  }
}

/** Nombre con el que se sube: si la imagen se recodificó como JPEG, la extensión pasa a .jpg. */
export function uploadFileName(file: File, uploaded: Blob): string {
  if (uploaded === file || uploaded.type !== 'image/jpeg' || file.type === 'image/jpeg') return file.name;
  return file.name.replace(/\.[^./\\]+$/, '') + '.jpg';
}

// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { EDITOR_MARKER, compressImage, fitWithin, uploadFileName } from '../../src/editor/media';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('EDITOR_MARKER', () => {
  test('constante', () => expect(EDITOR_MARKER).toBe('__ND_EDITOR__'));
});

describe('fitWithin', () => {
  test('reduce el lado mayor', () => {
    expect(fitWithin(3200, 1600, 1600)).toEqual({ width: 1600, height: 800 });
    expect(fitWithin(1000, 4000, 1600)).toEqual({ width: 400, height: 1600 });
  });
  test('no amplía', () => expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 }));
});

describe('uploadFileName', () => {
  test('cambia la extensión si se convirtió a JPEG', () => {
    const png = new File(['x'], 'Foto.PNG', { type: 'image/png' });
    expect(uploadFileName(png, new Blob(['y'], { type: 'image/jpeg' }))).toBe('Foto.jpg');
    expect(uploadFileName(png, png)).toBe('Foto.PNG');
  });
});

describe('compressImage', () => {
  test('SVG y GIF pasan sin cambios', async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', { type: 'image/svg+xml' });
    expect(await compressImage(svg)).toBe(svg);
    const gif = new File(['GIF89a'], 'a.gif', { type: 'image/gif' });
    expect(await compressImage(gif)).toBe(gif);
  });

  function stubCanvas(resultSize: number) {
    const drawn: number[] = [];
    const toBlob = vi.fn((cb: BlobCallback, type?: string, quality?: number) => {
      cb(new Blob([new Uint8Array(resultSize)], { type }));
      void quality;
    });
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 3200, height: 1600, close() {} })));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      drawImage: (_i: unknown, _x: number, _y: number, w: number, h: number) => drawn.push(w, h),
      set fillStyle(_v: string) {},
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(toBlob as never);
    return { toBlob, drawn };
  }

  test('reduce a 1600 px, JPEG 0.82', async () => {
    const { toBlob, drawn } = stubCanvas(100);
    const file = new File([new Uint8Array(5000)], 'grande.png', { type: 'image/png' });
    const out = await compressImage(file);
    expect(out).not.toBe(file);
    expect(out.type).toBe('image/jpeg');
    expect(drawn).toEqual([1600, 800]);
    expect(toBlob.mock.calls[0]?.[1]).toBe('image/jpeg');
    expect(toBlob.mock.calls[0]?.[2]).toBe(0.82);
  });

  test('si el resultado pesa más que el original, devuelve el original', async () => {
    stubCanvas(9000);
    const file = new File([new Uint8Array(5000)], 'grande.jpg', { type: 'image/jpeg' });
    expect(await compressImage(file)).toBe(file);
  });

  test('si no se puede decodificar, devuelve el original', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => { throw new Error('no'); }));
    const file = new File(['x'], 'rota.jpg', { type: 'image/jpeg' });
    expect(await compressImage(file)).toBe(file);
  });
});

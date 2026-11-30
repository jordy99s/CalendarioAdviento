// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { burstParticles, mountLights, mountSnow } from '../../src/ui/effects';

afterEach(() => {
  delete document.documentElement.dataset.effects;
  document.body.innerHTML = '';
  delete (HTMLElement.prototype as { animate?: unknown }).animate;
});

describe('mountSnow', () => {
  it('crea copos decorativos y nunca más de 18', () => {
    const off = mountSnow(document.body, 99);
    const layer = document.querySelector('.snow')!;
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.querySelectorAll('.snow__flake').length).toBe(18);
    off();
    expect(document.querySelector('.snow')).toBeNull();
  });

  it('los copos miden 4–10 px, con opacidad 0.5–0.9 y caída de 12–24 s', () => {
    mountSnow(document.body, 18);
    for (const f of document.querySelectorAll<HTMLElement>('.snow__flake')) {
      const size = parseFloat(f.style.getPropertyValue('--s'));
      const o = parseFloat(f.style.getPropertyValue('--o'));
      const dur = parseFloat(f.style.getPropertyValue('--dur'));
      expect(size).toBeGreaterThanOrEqual(4);
      expect(size).toBeLessThanOrEqual(10);
      expect(o).toBeGreaterThanOrEqual(0.5);
      expect(o).toBeLessThanOrEqual(0.9);
      expect(dur).toBeGreaterThanOrEqual(12);
      expect(dur).toBeLessThanOrEqual(24);
    }
  });
});

describe('mountLights', () => {
  it('limita a 8–12 bombillas y parpadeos de 3–6 s', () => {
    mountLights(document.body, 100);
    expect(document.querySelectorAll('.lights__bulb')).toHaveLength(12);
    document.body.innerHTML = '';
    mountLights(document.body, 1);
    expect(document.querySelectorAll('.lights__bulb')).toHaveLength(8);
    for (const b of document.querySelectorAll<HTMLElement>('.lights__bulb')) {
      const t = parseFloat(b.style.getPropertyValue('--twinkle'));
      expect(t).toBeGreaterThanOrEqual(3);
      expect(t).toBeLessThanOrEqual(6);
    }
  });

  it('es decorativa y se retira con la función devuelta', () => {
    const off = mountLights(document.body);
    expect(document.querySelector('.lights')!.getAttribute('aria-hidden')).toBe('true');
    off();
    expect(document.querySelector('.lights')).toBeNull();
  });
});

describe('burstParticles', () => {
  it('crea partículas con Element.animate y las elimina al terminar', async () => {
    let calls = 0;
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = function () {
      calls++;
      return { finished: Promise.resolve() };
    };
    const p = burstParticles(new DOMRect(10, 10, 40, 20), { count: 6, kinds: ['heart'], gold: true });
    expect(document.querySelectorAll('.particles__item')).toHaveLength(6);
    await p;
    expect(calls).toBe(6);
    expect(document.querySelector('.particles')).toBeNull();
  });

  it('acepta un punto {x, y}', async () => {
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => ({ finished: Promise.resolve() });
    await burstParticles({ x: 5, y: 5 }, { count: 2 });
    expect(document.querySelector('.particles')).toBeNull();
  });

  it('limpia aunque la animación se cancele', async () => {
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => ({ finished: Promise.reject(new Error('cancel')) });
    await burstParticles({ x: 5, y: 5 }, { count: 2 });
    expect(document.querySelector('.particles')).toBeNull();
  });

  it('limpia la capa aunque animate() lance una excepción', async () => {
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = () => {
      throw new Error('boom');
    };
    await burstParticles({ x: 5, y: 5 }, { count: 3 });
    expect(document.querySelector('.particles')).toBeNull();
  });

  it('no crea nada con data-effects="off"', async () => {
    document.documentElement.dataset.effects = 'off';
    await burstParticles({ x: 1, y: 1 });
    expect(document.querySelector('.particles')).toBeNull();
  });
});

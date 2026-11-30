// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import calendar from '../fixtures/content/calendar.json';
import type { CalendarConfig } from '../../src/content/types';
import { applyEffectsPreference, applyTheme, effectsEnabled, prefersReducedMotion } from '../../src/ui/theme';
import { burstParticles } from '../../src/ui/effects';
import { ui } from '../../src/ui/strings';
import { icon, icons } from '../../src/ui/icons';

const config = calendar as unknown as CalendarConfig;

afterEach(() => {
  delete document.documentElement.dataset.effects;
  document.body.innerHTML = '';
});

describe('applyTheme', () => {
  it('fija --wine (y el resto de colores) en el elemento raíz', () => {
    const root = document.createElement('div');
    applyTheme(config, root);
    expect(root.style.getPropertyValue('--wine')).toBe(config.theme.colors.wine);
    for (const k of ['rose', 'blush', 'red', 'cream', 'gold'] as const) {
      expect(root.style.getPropertyValue(`--${k}`)).toBe(config.theme.colors[k]);
    }
  });

  it('usa documentElement por defecto', () => {
    applyTheme(config);
    expect(document.documentElement.style.getPropertyValue('--wine')).toBe(config.theme.colors.wine);
  });
});

describe('efectos', () => {
  it('applyEffectsPreference(false) fija data-effects="off"', () => {
    applyEffectsPreference(false);
    expect(document.documentElement.dataset.effects).toBe('off');
    applyEffectsPreference(true);
    expect(document.documentElement.dataset.effects).toBe('on');
  });

  it('prefersReducedMotion es false si matchMedia no existe o no coincide', () => {
    expect(prefersReducedMotion()).toBe(false);
  });

  it('prefersReducedMotion lee la media query', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce') })) as never;
    try {
      expect(prefersReducedMotion()).toBe(true);
      expect(effectsEnabled({ effects: true })).toBe(false);
    } finally {
      window.matchMedia = original;
    }
  });

  it('effectsEnabled respeta la preferencia propia', () => {
    expect(effectsEnabled({ effects: true })).toBe(true);
    expect(effectsEnabled({ effects: false })).toBe(false);
  });

  it('burstParticles resuelve sin crear nodos con data-effects="off"', async () => {
    applyEffectsPreference(false);
    const before = document.body.childElementCount;
    await burstParticles({ x: 10, y: 10 });
    expect(document.body.childElementCount).toBe(before);
  });
});

describe('icons y strings', () => {
  it('icon() devuelve un SVG aria-hidden sin label', () => {
    const svg = icon('lock');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('width')).toBe('24');
  });

  it('icon() con label expone role=img y aria-label', () => {
    const svg = icon('heart', { size: 32, label: 'Corazón' });
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Corazón');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);
    expect(svg.getAttribute('width')).toBe('32');
  });

  it('todos los iconos requeridos existen', () => {
    for (const n of ['lock', 'heart', 'heartFilled', 'sparkle', 'envelope', 'gift', 'music', 'musicOff', 'close', 'chevronLeft', 'chevronRight', 'play', 'album', 'calendar', 'star', 'pen']) {
      expect(icons).toHaveProperty(n);
      expect(icon(n as keyof typeof icons).querySelector('path, circle, rect, g')).not.toBeNull();
    }
  });

  it('ui contiene las etiquetas básicas', () => {
    expect(ui.close).toBe('Cerrar');
    expect(ui.album).toBe('Nuestro álbum');
  });
});

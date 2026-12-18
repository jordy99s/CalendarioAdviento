// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { blockSchemas, validateBlock } from '../../src/content/block-schema';
import type { Block } from '../../src/content/types';
import { clock } from '../../src/core/clock';

type CounterBlock = Extract<Block, { type: 'counter' }>;

const realNow = clock.now;
// 15 dic 2026, 12:30:45 en Managua (UTC-6)
const NOW = '2026-12-15T18:30:45Z';

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 16, resolveMedia: (s) => s, openLightbox: vi.fn(), timeZone: 'America/Managua', ...overrides };
}

const counter = (extra: Partial<CounterBlock> = {}): Block => ({ type: 'counter', date: '2025-04-26', ...extra });

function mount(block: Block, ctx = makeCtx()): HTMLElement {
  const el = renderBlock(block, ctx);
  document.body.append(el);
  return el;
}

const unit = (el: HTMLElement, name: string) => el.querySelector<HTMLElement>(`.counter__unit[data-unit="${name}"]`)!;
const num = (el: HTMLElement, name: string) => unit(el, name).querySelector('.counter__num')!.textContent;
const label = (el: HTMLElement, name: string) => unit(el, name).querySelector('.counter__label')!.textContent;
const total = (el: HTMLElement, name: string) =>
  el.querySelector(`.counter__total [data-unit="${name}"]`)!.textContent!.replace(/\D/g, '');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW));
  clock.now = () => new Date();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  clock.now = realNow;
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('esquema del contador', () => {
  it('acepta una fecha, con o sin hora, y una dirección conocida', () => {
    expect(validateBlock({ type: 'counter', date: '2025-04-26' }, 'b')).toEqual([]);
    expect(validateBlock({ type: 'counter', date: '2025-04-26 20:15', direction: 'since' }, 'b')).toEqual([]);
    expect(validateBlock({ type: 'counter', date: '2026-12-21', direction: 'until', doneText: '¡Hoy!' }, 'b')).toEqual([]);
  });

  it('rechaza fechas mal escritas o imposibles, y direcciones desconocidas', () => {
    for (const date of ['', '26/04/2025', '2025-4-26', '2025-02-30', '2025-13-01', '2025-04-26 24:00', '2025-04-26 10:60', 20250426]) {
      const errors = validateBlock({ type: 'counter', date }, 'b');
      expect(errors.length, String(date)).toBeGreaterThan(0);
    }
    expect(validateBlock({ type: 'counter' }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'counter', date: '2025-04-26', direction: 'later' }, 'b').length).toBeGreaterThan(0);
  });

  it('create() deja un contador "desde" listo para escribir la fecha', () => {
    expect(blockSchemas.counter.create()).toMatchObject({ type: 'counter', direction: 'since' });
  });
});

describe('contador "desde"', () => {
  it('desde el 26/04/2025 marca 1 año, 7 meses, 19 días y la hora de Managua', () => {
    const el = mount(counter());
    expect(el.classList.contains('block--counter')).toBe(true);
    expect(num(el, 'years')).toBe('1');
    expect(label(el, 'years')).toBe('año');
    expect(num(el, 'months')).toBe('7');
    expect(label(el, 'months')).toBe('meses');
    expect(num(el, 'days')).toBe('19');
    expect(label(el, 'days')).toBe('días');
    expect(num(el, 'hours')).toBe('12');
    expect(num(el, 'minutes')).toBe('30');
    expect(num(el, 'seconds')).toBe('45');
  });

  it('muestra el total en días, horas y minutos', () => {
    const el = mount(counter());
    expect(total(el, 'days')).toBe('598');
    expect(total(el, 'hours')).toBe('14364');
    expect(total(el, 'minutes')).toBe('861870');
  });

  it('avanza cada segundo y deja de contar al quitarlo de la página', () => {
    const el = mount(counter());
    vi.advanceTimersByTime(1000);
    expect(num(el, 'seconds')).toBe('46');
    vi.advanceTimersByTime(15_000);
    expect(num(el, 'minutes')).toBe('31');
    expect(num(el, 'seconds')).toBe('01');
    el.remove();
    vi.advanceTimersByTime(1000);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('usa la zona horaria del calendario', () => {
    const el = mount(counter(), makeCtx({ timeZone: 'UTC' }));
    expect(num(el, 'hours')).toBe('18');
  });

  it('acepta una hora y suma meses sin pasarse en meses cortos', () => {
    vi.setSystemTime(new Date('2025-03-01T12:00:00Z'));
    const el = mount(counter({ date: '2025-01-31' }), makeCtx({ timeZone: 'UTC' }));
    expect(unit(el, 'years').hidden).toBe(true);
    expect(num(el, 'months')).toBe('1');
    expect(label(el, 'months')).toBe('mes');
    expect(num(el, 'days')).toBe('1');
    expect(label(el, 'days')).toBe('día');
    expect(num(el, 'hours')).toBe('12');

    const withTime = mount(counter({ date: '2025-03-01 10:15' }), makeCtx({ timeZone: 'UTC' }));
    expect(num(withTime, 'days')).toBe('0');
    expect(num(withTime, 'hours')).toBe('01');
    expect(num(withTime, 'minutes')).toBe('45');
  });

  it('si la fecha aún no llega, se queda en cero (nunca negativo)', () => {
    const el = mount(counter({ date: '2027-01-01' }));
    expect(num(el, 'days')).toBe('0');
    expect(num(el, 'hours')).toBe('00');
    expect(num(el, 'seconds')).toBe('00');
  });
});

describe('contador "hasta"', () => {
  it('cuenta lo que falta y oculta años y meses en cero; sin totales', () => {
    const el = mount(counter({ date: '2026-12-21', direction: 'until' }));
    expect(unit(el, 'years').hidden).toBe(true);
    expect(unit(el, 'months').hidden).toBe(true);
    expect(num(el, 'days')).toBe('5');
    expect(num(el, 'hours')).toBe('11');
    expect(num(el, 'minutes')).toBe('29');
    expect(num(el, 'seconds')).toBe('15');
    expect(el.querySelector('.counter__total')).toBeNull();
    expect(el.hasAttribute('data-clock-only')).toBe(false);
    expect(el.querySelector<HTMLElement>('.counter__big')!.hidden).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(num(el, 'seconds')).toBe('14');
  });

  it('con menos de un día no muestra "0 días": solo el reloj, más grande', () => {
    const el = mount(counter({ date: '2026-12-16', direction: 'until' }));
    expect(el.hasAttribute('data-clock-only')).toBe(true);
    expect(el.querySelector<HTMLElement>('.counter__big')!.hidden).toBe(true);
    expect(num(el, 'hours')).toBe('11');
    expect(num(el, 'minutes')).toBe('29');
    expect(num(el, 'seconds')).toBe('15');
  });

  it('al llegar la fecha muestra el mensaje final, también si llega con la sorpresa abierta', () => {
    const el = mount(counter({ date: '2026-12-15 12:30', direction: 'until', doneText: '¡Ya es su cumpleaños!' }));
    // 12:30 ya pasó: llegó
    expect(el.hasAttribute('data-done')).toBe(true);
    expect(el.querySelector('.counter__done')!.textContent).toBe('¡Ya es su cumpleaños!');

    const live = mount(counter({ date: '2026-12-15 12:31', direction: 'until' }));
    expect(live.hasAttribute('data-done')).toBe(false);
    vi.advanceTimersByTime(15_000);
    expect(live.hasAttribute('data-done')).toBe(true);
    expect(live.querySelector('.counter__done')!.textContent).toBe('¡Ya llegó el día!');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('textos', () => {
  it('el texto del contenido entra como texto, nunca como HTML', () => {
    const el = mount(counter({ eyebrow: '<i>arriba</i>', title: '<b>Juntos</b>', caption: '<img src=x onerror=alert(1)>' }));
    expect(el.querySelector('.counter__eyebrow')!.textContent).toBe('<i>arriba</i>');
    expect(el.querySelector('.counter__title')!.textContent).toBe('<b>Juntos</b>');
    expect(el.querySelector('.counter__caption')!.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(el.querySelector('img, b, i')).toBeNull();
  });

  it('el reloj es un "timer" para lectores de pantalla (no anuncia cada segundo)', () => {
    const el = mount(counter());
    expect(el.querySelector('[role="timer"]')).not.toBeNull();
  });

  it('una fecha inválida no rompe la sorpresa: bloque de error amable', () => {
    const el = mount(counter({ date: 'mañana' }));
    expect(el.classList.contains('block--error')).toBe(true);
  });
});

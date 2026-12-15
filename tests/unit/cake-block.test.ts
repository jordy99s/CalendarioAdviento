// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { blockSchemas, validateBlock } from '../../src/content/block-schema';
import type { Block } from '../../src/content/types';
import { validateDay } from '../../src/content/validate';

type Answers = NonNullable<RenderContext['answers']>;
type CakeBlock = Extract<Block, { type: 'cake' }>;

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 21, resolveMedia: (src) => `/resolved/${src}`, openLightbox: vi.fn(), ...overrides };
}

const memoryAnswers = (initial: Record<string, 'yes' | 'no'> = {}) => {
  const map = new Map(Object.entries(initial));
  const answers: Answers = {
    get: vi.fn((id: string) => map.get(id) ?? null),
    set: vi.fn((id: string, v: 'yes' | 'no' | null) => {
      if (v === null) map.delete(id);
      else map.set(id, v);
    }),
  };
  return { answers, map };
};

const cake = (extra: Partial<CakeBlock> = {}): Block => ({
  type: 'cake',
  blocks: [{ type: 'letter', content: 'Feliz cumpleaños, mi amor.' }],
  ...extra,
});

const candles = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button.candle'));
const blowAll = (el: HTMLElement) => candles(el).forEach((c) => c.click());

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.effects;
  document.body.replaceChildren();
});

describe('cake: esquema', () => {
  it('un pastel sin campos es válido y create() trae textos de ejemplo', () => {
    expect(validateBlock({ type: 'cake' }, 'b')).toEqual([]);
    const created = blockSchemas.cake.create() as CakeBlock;
    expect(created.type).toBe('cake');
    expect(created.candles).toBe('5');
    expect(validateBlock(created, 'b')).toEqual([]);
  });

  it('velitas de 1 a 9; edad de 1 a 3 cifras; id con el formato de las respuestas', () => {
    expect(validateBlock({ type: 'cake', candles: '0' }, 'b')).toEqual([expect.stringContaining('b.candles')]);
    expect(validateBlock({ type: 'cake', candles: 5 }, 'b')).toEqual([expect.stringContaining('b.candles')]);
    expect(validateBlock({ type: 'cake', age: '25' }, 'b')).toEqual([]);
    expect(validateBlock({ type: 'cake', age: '2a' }, 'b')).toEqual([expect.stringContaining('b.age')]);
    expect(validateBlock({ type: 'cake', age: '1234' }, 'b')).toEqual([expect.stringContaining('b.age')]);
    expect(validateBlock({ type: 'cake', id: 'Pastel' }, 'b')).toEqual([expect.stringContaining('b.id')]);
  });

  it('lo que se revela puede llevar una carta, pero no otro pastel', () => {
    expect(validateBlock(cake(), 'b')).toEqual([]);
    expect(validateBlock({ type: 'cake', blocks: [{ type: 'cake' }] }, 'b')).toEqual([expect.stringContaining('b.blocks[0].type')]);
    expect(validateBlock({ type: 'cake', blocks: [{ type: 'letter', content: 'x', blocks: [{ type: 'cake' }] }] }, 'b')).toEqual([
      expect.stringContaining('b.blocks[0].blocks[0].type'),
    ]);
  });

  it('una carta no puede llevar un pastel', () => {
    expect(validateBlock({ type: 'letter', content: 'x', blocks: [{ type: 'cake' }] }, 'b')).toEqual([expect.stringContaining('b.blocks[0].type')]);
  });

  it('dos pasteles con el mismo id en un día son un error; un pastel y una pregunta no chocan', () => {
    const day = (blocks: Block[]) => validateDay({ day: 21, published: true, title: 'x', blocks }, { expectedDay: 21, maxDay: 24 });
    expect(day([{ type: 'cake' }, { type: 'cake' }]).ok).toBe(false);
    expect(day([{ type: 'cake' }, { type: 'cake', id: 'otro' }]).ok).toBe(true);
    expect(day([{ type: 'cake' }, { type: 'question', question: '¿Sí?' }]).ok).toBe(true);
    // una pregunta dentro de lo que revela el pastel también cuenta
    expect(day([{ type: 'cake', blocks: [{ type: 'question', question: '¿Sí?' }] }, { type: 'question', question: '¿Y?' }]).ok).toBe(false);
  });
});

describe('cake: render', () => {
  it('velitas normales: tantas como diga "candles" (5 por defecto), cada una es un botón con nombre', () => {
    expect(candles(renderBlock(cake(), makeCtx()))).toHaveLength(5);
    const el = renderBlock(cake({ candles: '3' }), makeCtx());
    const cs = candles(el);
    expect(cs).toHaveLength(3);
    expect(cs[0]!.getAttribute('aria-label')).toBe('Apagar la velita 1 de 3');
    expect(el.classList.contains('block--cake')).toBe(true);
  });

  it('con edad, una vela por cifra con el número', () => {
    const el = renderBlock(cake({ age: '25', candles: '7' }), makeCtx());
    const cs = candles(el);
    expect(cs.map((c) => c.textContent)).toEqual(['2', '5']);
    expect(cs.every((c) => c.classList.contains('candle--num'))).toBe(true);
  });

  it('textos por defecto y textos propios (siempre como texto, nunca HTML)', () => {
    const plain = renderBlock(cake(), makeCtx());
    expect(plain.querySelector('.cake__title')!.textContent).toBe('Cierre los ojitos, pida un deseo y apague sus velitas');
    const evil = '<img src=x onerror="alert(1)">';
    const el = renderBlock(cake({ eyebrow: evil, title: evil, doneTitle: evil, wish: evil }), makeCtx());
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.cake__eyebrow')!.textContent).toBe(evil);
    expect(el.querySelector('.cake__title')!.textContent).toBe(evil);
  });

  it('lo de dentro no se muestra (inert) hasta apagar todas las velitas', () => {
    const { answers } = memoryAnswers();
    const el = renderBlock(cake({ wish: 'Que se cumpla.', doneTitle: '¡Feliz cumpleaños!' }), makeCtx({ answers }));
    const after = el.querySelector<HTMLElement>('.cake__after')!;
    expect(after.inert).toBe(true);
    expect(el.querySelector('.letter')).toBeNull();

    const cs = candles(el);
    cs[0]!.click();
    expect(cs[0]!.classList.contains('is-out')).toBe(true);
    expect(cs[0]!.disabled).toBe(true);
    expect(el.hasAttribute('data-done')).toBe(false);
    expect(answers.set).not.toHaveBeenCalled();

    cs.slice(1).forEach((c) => c.click());
    vi.runAllTimers();
    expect(el.hasAttribute('data-done')).toBe(true);
    expect(after.inert).toBe(false);
    expect(answers.set).toHaveBeenCalledWith('pastel', 'yes');
    expect(el.querySelector('.cake__title')!.textContent).toBe('¡Feliz cumpleaños!');
    expect(el.querySelector('.cake__wish')!.textContent).toBe('Que se cumpla.');
    expect(el.querySelector('.letter')!.textContent).toContain('Feliz cumpleaños, mi amor.');
  });

  it('si ya las había apagado, abre apagado y con lo de dentro visible, sin confeti', () => {
    const { answers } = memoryAnswers({ pastel: 'yes' });
    const el = renderBlock(cake(), makeCtx({ answers }));
    document.body.append(el);
    expect(el.hasAttribute('data-done')).toBe(true);
    expect(candles(el).every((c) => c.classList.contains('is-out'))).toBe(true);
    expect(el.querySelector('.letter')).not.toBeNull();
    expect(document.querySelectorAll('.cake-confetti').length).toBe(0);
  });

  it('el confeti sale al apagarlas y se limpia solo; sin confeti con efectos apagados', () => {
    const el = renderBlock(cake(), makeCtx());
    document.body.append(el);
    blowAll(el);
    vi.advanceTimersByTime(500);
    expect(document.querySelectorAll('.cake-confetti').length).toBeGreaterThan(0);
    vi.advanceTimersByTime(6000);
    expect(document.querySelectorAll('.cake-confetti').length).toBe(0);

    document.documentElement.dataset.effects = 'off';
    const calm = renderBlock(cake(), makeCtx());
    document.body.append(calm);
    blowAll(calm);
    vi.advanceTimersByTime(500);
    expect(document.querySelectorAll('.cake-confetti').length).toBe(0);
  });

  it('"Encender otra vez" olvida el soplido y vuelve a enfocar la primera velita', () => {
    const { answers } = memoryAnswers({ pastel: 'yes' });
    const el = renderBlock(cake(), makeCtx({ answers }));
    document.body.append(el);
    el.querySelector<HTMLButtonElement>('.cake__again')!.click();
    expect(answers.set).toHaveBeenCalledWith('pastel', null);
    expect(el.hasAttribute('data-done')).toBe(false);
    expect(candles(el).every((c) => !c.disabled && !c.classList.contains('is-out'))).toBe(true);
    expect(document.activeElement).toBe(candles(el)[0]);
  });

  it('usa el id propio si lo tiene', () => {
    const { answers } = memoryAnswers();
    const el = renderBlock(cake({ id: 'pastel-2', candles: '1' }), makeCtx({ answers }));
    blowAll(el);
    vi.runAllTimers();
    expect(answers.set).toHaveBeenCalledWith('pastel-2', 'yes');
  });

  it('sin ctx.answers funciona en memoria (vista previa del editor)', () => {
    const el = renderBlock(cake({ candles: '2' }), makeCtx());
    blowAll(el);
    vi.runAllTimers();
    expect(el.hasAttribute('data-done')).toBe(true);
  });

  it('sin micrófono disponible no ofrece soplar (jsdom no tiene getUserMedia)', () => {
    const el = renderBlock(cake(), makeCtx());
    expect(el.querySelector<HTMLButtonElement>('.cake__blow')!.hidden).toBe(true);
    expect(el.querySelector('.cake__hint')!.textContent).toBe('Toque cada velita para apagarla.');
  });

  it('con micrófono (contexto seguro) ofrece soplar', () => {
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true });
    try {
      const el = renderBlock(cake(), makeCtx());
      expect(el.querySelector<HTMLButtonElement>('.cake__blow')!.hidden).toBe(false);
    } finally {
      delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    }
  });
});

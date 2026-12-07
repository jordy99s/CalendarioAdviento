// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { validateDay } from '../../src/content/validate';
import type { Block } from '../../src/content/types';

type Answers = NonNullable<RenderContext['answers']>;
type CouponBlock = Extract<Block, { type: 'coupon' }>;

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 8, resolveMedia: (src) => src, openLightbox: vi.fn(), ...overrides };
}

const memoryAnswers = () => {
  const map = new Map<string, 'yes' | 'no'>();
  const answers: Answers = {
    get: vi.fn((id: string) => map.get(id) ?? null),
    set: vi.fn((id: string, v: 'yes' | 'no' | null) => {
      if (v === null) map.delete(id);
      else map.set(id, v);
    }),
  };
  return answers;
};

const coupon = (extra: Partial<CouponBlock> = {}): Block => ({ type: 'coupon', title: 'Vale por una cita', ...extra });
const button = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button.coupon__redeem')!;
const status = (el: HTMLElement) => el.querySelector<HTMLElement>('.coupon__status')!;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('coupon: antes de canjear', () => {
  it('muestra título, detalle y un botón "Canjear" habilitado', () => {
    const el = renderBlock(coupon({ description: 'Cena y película.' }), makeCtx());
    expect(el.querySelector('.coupon__title')!.textContent).toBe('Vale por una cita');
    expect(el.querySelector('.coupon__description')!.textContent).toBe('Cena y película.');
    expect(button(el).textContent).toBe('Canjear');
    expect(button(el).disabled).toBe(false);
    expect(status(el).textContent).toBe('');
  });

  it('un título vacío o un id inválido dan .block--error', () => {
    expect(renderBlock(coupon({ title: '  ' }), makeCtx()).classList.contains('block--error')).toBe(true);
    expect(renderBlock(coupon({ id: 'Mal Id' }), makeCtx()).classList.contains('block--error')).toBe(true);
  });
});

describe('coupon: canjear', () => {
  it('guarda el canje, inhabilita el botón y muestra el mensaje', () => {
    const answers = memoryAnswers();
    const el = renderBlock(coupon({ redeemedReply: 'Mándeme una captura.' }), makeCtx({ answers }));
    document.body.append(el);
    button(el).click();
    expect(answers.set).toHaveBeenCalledWith('cupon', 'yes');
    expect(button(el).disabled).toBe(true);
    expect(button(el).textContent).toBe('Canjeado');
    expect(status(el).textContent).toBe('Mándeme una captura.');
    expect(document.activeElement).toBe(status(el));
  });

  it('al volver a abrir la sorpresa sigue inhabilitado y no escribe de nuevo', () => {
    const answers = memoryAnswers();
    button(renderBlock(coupon(), makeCtx({ answers }))).click();
    const again = renderBlock(coupon(), makeCtx({ answers }));
    expect(button(again).disabled).toBe(true);
    expect(button(again).textContent).toBe('Canjeado');
    expect(status(again).textContent).toBe('Cupón canjeado');
    expect(answers.set).toHaveBeenCalledTimes(1);
  });

  it('sin ctx.answers (vista previa del editor) también se inhabilita', () => {
    const el = renderBlock(coupon(), makeCtx());
    button(el).click();
    expect(button(el).disabled).toBe(true);
  });
});

describe('coupon: validación del día', () => {
  const day = (blocks: unknown[]) => validateDay({ day: 8, published: true, title: 'x', blocks });

  it('exige título y rechaza un id inválido', () => {
    expect(day([{ type: 'coupon', title: 'Vale' }]).ok).toBe(true);
    expect(day([{ type: 'coupon' }]).errors.join('\n')).toContain('blocks[0].title');
    expect(day([{ type: 'coupon', title: 'Vale', id: 'MAL' }]).errors.join('\n')).toContain('blocks[0].id');
  });

  it('dos cupones del mismo día no pueden compartir id', () => {
    expect(day([{ type: 'coupon', title: 'A' }, { type: 'coupon', title: 'B' }]).errors.join('\n')).toContain('"cupon"');
    expect(day([{ type: 'coupon', title: 'A' }, { type: 'coupon', title: 'B', id: 'otro' }]).ok).toBe(true);
  });

  it('un cupón tampoco puede compartir id con una pregunta, ni dentro de una carta', () => {
    const r = day([
      { type: 'question', question: '¿?', id: 'igual' },
      { type: 'letter', content: 'x', blocks: [{ type: 'coupon', title: 'A', id: 'igual' }] },
    ]);
    expect(r.errors.join('\n')).toContain('"igual"');
  });
});

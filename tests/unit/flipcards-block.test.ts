// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { blockSchemas, validateBlock } from '../../src/content/block-schema';
import type { Block } from '../../src/content/types';

type FlipBlock = Extract<Block, { type: 'flipcards' }>;

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 17, resolveMedia: (src) => `/resolved/${src}`, openLightbox: vi.fn(), ...overrides };
}

const flip = (extra: Partial<FlipBlock> = {}): Block => ({
  type: 'flipcards',
  cards: [
    { front: 'La primera vez que la vi', back: 'Supe que iba a ser especial.' },
    { front: 'Lo que más me gusta', back: 'Su risa.', image: 'media/day-17/risa.jpg', alt: 'Ella riéndose' },
    { front: 'Mi promesa', back: 'Cuidarla siempre.' },
  ],
  ...extra,
});

function mount(block: Block, ctx = makeCtx()): HTMLElement {
  const el = renderBlock(block, ctx);
  document.body.append(el);
  return el;
}

const cards = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button.flipcard'));

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('esquema de las tarjetas', () => {
  it('acepta de 1 a 12 tarjetas con frente y reverso; imagen opcional', () => {
    expect(validateBlock(flip(), 'b')).toEqual([]);
    expect(validateBlock({ type: 'flipcards', title: 'x', intro: 'y', doneText: 'z', cards: [{ front: 'a', back: 'b' }] }, 'b')).toEqual([]);
  });

  it('rechaza listas vacías, demasiado largas o tarjetas incompletas', () => {
    const card = { front: 'a', back: 'b' };
    expect(validateBlock({ type: 'flipcards', cards: [] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'flipcards' }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'flipcards', cards: Array.from({ length: 13 }, () => card) }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'flipcards', cards: [{ front: 'a' }] }, 'b')).toEqual(['b.cards[0].back: es obligatorio']);
    expect(validateBlock({ type: 'flipcards', cards: [{ front: ' ', back: 'b' }] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'flipcards', cards: ['hola'] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'flipcards', cards: [{ ...card, image: '../secreto.jpg' }] }, 'b').length).toBeGreaterThan(0);
  });

  it('create() trae dos tarjetas vacías para empezar', () => {
    expect(blockSchemas.flipcards.create()).toEqual({ type: 'flipcards', cards: [{ front: '', back: '' }, { front: '', back: '' }] });
  });
});

describe('tarjetas que se voltean', () => {
  it('pinta una tarjeta-botón por elemento, boca abajo, con frente visible y reverso oculto', () => {
    const el = mount(flip({ title: 'Cositas de nosotros', intro: 'Toque cada tarjeta.' }));
    expect(el.classList.contains('block--flipcards')).toBe(true);
    expect(el.querySelector('.flipcards__title')!.textContent).toBe('Cositas de nosotros');
    expect(el.querySelector('.flipcards__intro')!.textContent).toBe('Toque cada tarjeta.');
    const cs = cards(el);
    expect(cs).toHaveLength(3);
    expect(cs[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(cs[0]!.querySelector('.flipcard__front')!.textContent).toContain('La primera vez que la vi');
    expect(cs[0]!.querySelector('.flipcard__back')!.getAttribute('aria-hidden')).toBe('true');
    expect(cs[0]!.querySelector('.flipcard__front')!.hasAttribute('aria-hidden')).toBe(false);
  });

  it('al tocarla se voltea y muestra el reverso; al tocarla otra vez vuelve', () => {
    const el = mount(flip());
    const c = cards(el)[0]!;
    c.click();
    expect(c.classList.contains('is-flipped')).toBe(true);
    expect(c.getAttribute('aria-pressed')).toBe('true');
    expect(c.querySelector('.flipcard__back')!.hasAttribute('aria-hidden')).toBe(false);
    expect(c.querySelector('.flipcard__front')!.getAttribute('aria-hidden')).toBe('true');
    expect(c.querySelector('.flipcard__back')!.textContent).toBe('Supe que iba a ser especial.');
    c.click();
    expect(c.classList.contains('is-flipped')).toBe(false);
    expect(c.getAttribute('aria-pressed')).toBe('false');
  });

  it('la imagen va en el frente, con su ruta resuelta y su descripción', () => {
    const el = mount(flip());
    const img = cards(el)[1]!.querySelector<HTMLImageElement>('.flipcard__front img')!;
    expect(img.getAttribute('src')).toBe('/resolved/media/day-17/risa.jpg');
    expect(img.alt).toBe('Ella riéndose');
    expect(cards(el)[1]!.classList.contains('flipcard--photo')).toBe(true);
    expect(cards(el)[0]!.querySelector('img')).toBeNull();
  });

  it('cuenta las que ya volteó y, al voltearlas todas, muestra el mensaje final', () => {
    const el = mount(flip({ doneText: '¡Las vio todas, mi amor!' }));
    const progress = el.querySelector('.flipcards__progress')!;
    const done = el.querySelector<HTMLElement>('.flipcards__done')!;
    expect(progress.textContent).toBe('0 de 3');
    expect(done.hidden).toBe(true);
    cards(el)[0]!.click();
    cards(el)[2]!.click();
    expect(progress.textContent).toBe('2 de 3');
    cards(el)[0]!.click(); // volver a voltear una ya vista no la descuenta
    expect(progress.textContent).toBe('2 de 3');
    cards(el)[1]!.click();
    expect(progress.textContent).toBe('3 de 3');
    expect(done.hidden).toBe(false);
    expect(done.textContent).toBe('¡Las vio todas, mi amor!');
    expect(el.hasAttribute('data-done')).toBe(true);
  });

  it('sin doneText no hay mensaje final, pero sí contador', () => {
    const el = mount(flip());
    expect(el.querySelector('.flipcards__done')).toBeNull();
    cards(el).forEach((c) => c.click());
    expect(el.hasAttribute('data-done')).toBe(true);
  });

  it('el texto del contenido entra como texto, nunca como HTML; los saltos de línea se respetan con CSS', () => {
    const el = mount(
      flip({
        title: '<b>t</b>',
        intro: '<i>i</i>',
        doneText: '<u>d</u>',
        cards: [{ front: '<img src=x onerror=alert(1)>', back: 'línea 1\n<script>x</script>' }],
      }),
    );
    expect(el.querySelector('img, b, i, u, script')).toBeNull();
    expect(el.querySelector('.flipcard__back')!.textContent).toBe('línea 1\n<script>x</script>');
  });

  it('una lista sin tarjetas no rompe la sorpresa: bloque de error amable', () => {
    const el = mount({ type: 'flipcards', cards: [] } as Block);
    expect(el.classList.contains('block--error')).toBe(true);
  });
});

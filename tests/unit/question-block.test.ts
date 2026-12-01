// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import type { Block } from '../../src/content/types';

type Answers = NonNullable<RenderContext['answers']>;
type QuestionBlock = Extract<Block, { type: 'question' }>;

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 7, resolveMedia: (src) => `/resolved/${src}`, openLightbox: vi.fn(), ...overrides };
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

const q = (extra: Partial<QuestionBlock> = {}): Block => ({
  type: 'question',
  question: '¿Pasamos la Navidad juntos?',
  yesReply: 'Entonces es una cita.',
  noReply: 'Está bien, igual te quiero.',
  ...extra,
});

const opts = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button.ask__opt'));
const label = (b: HTMLElement) => b.querySelector('.ask__label')!.textContent;
const burstCount = (el: HTMLElement) => el.querySelectorAll('.ask__burst').length;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.effects;
  document.body.replaceChildren();
});

describe('question: marcado y accesibilidad', () => {
  it('sección .ask, h3 con id, grupo etiquetado y dos botones aria-pressed', () => {
    const el = renderBlock(q({ eyebrow: 'Una pregunta para ti…' }), makeCtx());
    expect(el.tagName).toBe('SECTION');
    expect(el.classList.contains('block')).toBe(true);
    expect(el.classList.contains('block--question')).toBe(true);
    expect(el.classList.contains('ask')).toBe(true);
    const heading = el.querySelector('h3.ask__q')!;
    expect(heading.textContent).toBe('¿Pasamos la Navidad juntos?');
    expect(heading.id).toMatch(/^ask-q-7-pregunta-\d+$/);
    const group = el.querySelector('.ask__options')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-labelledby')).toBe(heading.id);
    expect(el.querySelector('p.hand.ask__eyebrow')?.textContent).toBe('Una pregunta para ti…');
    const [yes, no] = opts(el);
    for (const b of [yes!, no!]) {
      expect(b.type).toBe('button');
      expect(b.getAttribute('aria-pressed')).toBe('false');
      expect(b.hasAttribute('role')).toBe(false);
    }
    expect(yes!.classList.contains('ask__opt--yes')).toBe(true);
    expect(no!.classList.contains('ask__opt--no')).toBe(true);
    expect(el.hasAttribute('data-answered')).toBe(false);
  });

  it('los ids de encabezado son únicos aunque se renderice dos veces', () => {
    const a = renderBlock(q(), makeCtx());
    const b = renderBlock(q(), makeCtx());
    expect(a.querySelector('.ask__q')!.id).not.toBe(b.querySelector('.ask__q')!.id);
    expect(a.querySelector('.ask__options')!.getAttribute('aria-labelledby')).toBe(a.querySelector('.ask__q')!.id);
  });

  it('el nombre accesible de cada botón es solo su etiqueta (el arte es decorativo)', () => {
    const el = renderBlock(q(), makeCtx());
    for (const b of opts(el)) {
      expect(b.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
      expect(b.querySelector('.ask__tick')!.getAttribute('aria-hidden')).toBe('true');
    }
    expect(label(opts(el)[0]!)).toBe('¡Sí!');
  });

  it('el aviso de guardado queda inerte mientras no hay respuesta', () => {
    const el = renderBlock(q(), makeCtx());
    const reply = el.querySelector('.ask__reply')!;
    expect(reply.hasAttribute('inert')).toBe(true);
    opts(el)[0]!.click();
    expect(reply.hasAttribute('inert')).toBe(false);
    el.querySelector<HTMLButtonElement>('button.ask__change')!.click();
    expect(reply.hasAttribute('inert')).toBe(true);
  });

  it('una pregunta vacía o un id inválido dan .block--error', () => {
    expect(renderBlock(q({ question: '  ' }), makeCtx()).classList.contains('block--error')).toBe(true);
    expect(renderBlock(q({ id: 'Mal Id' }), makeCtx()).classList.contains('block--error')).toBe(true);
  });
});

describe('question: textos', () => {
  it('etiquetas por defecto "¡Sí!" y "No"; sin eyebrow no hay elemento', () => {
    const el = renderBlock(q(), makeCtx());
    const [yes, no] = opts(el);
    expect(label(yes!)).toBe('¡Sí!');
    expect(label(no!)).toBe('No');
    expect(el.querySelector('.ask__eyebrow')).toBeNull();
    expect(renderBlock(q({ eyebrow: '' }), makeCtx()).querySelector('.ask__eyebrow')).toBeNull();
    const blank = renderBlock(q({ yesLabel: '', noLabel: '' }), makeCtx());
    expect(label(opts(blank)[0]!)).toBe('¡Sí!');
    expect(label(opts(blank)[1]!)).toBe('No');
  });

  it('etiquetas personalizadas', () => {
    const el = renderBlock(q({ yesLabel: '¡Claro que sí!', noLabel: 'Todavía no' }), makeCtx());
    expect(label(opts(el)[0]!)).toBe('¡Claro que sí!');
    expect(label(opts(el)[1]!)).toBe('Todavía no');
  });

  it('el texto del usuario va como texto, nunca como HTML', () => {
    const evil = '<img src=x onerror=alert(1)>';
    const el = renderBlock(
      q({ question: evil, eyebrow: evil, yesLabel: evil, noLabel: evil, yesReply: evil, noReply: evil }),
      makeCtx(),
    );
    opts(el)[0]!.click();
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('.ask__q')!.textContent).toBe(evil);
    expect(el.querySelector('.ask__eyebrow')!.textContent).toBe(evil);
    expect(label(opts(el)[0]!)).toBe(evil);
    expect(el.querySelector('.ask__msg')!.textContent).toBe(evil);
  });

  it('las respuestas no se interpretan como Markdown', () => {
    const el = renderBlock(q({ yesReply: 'Hola **amor**' }), makeCtx());
    opts(el)[0]!.click();
    expect(el.querySelector('.ask__msg strong')).toBeNull();
    expect(el.querySelector('.ask__msg')!.textContent).toBe('Hola **amor**');
  });

  it('respuesta vacía: ni párrafo de mensaje ni texto, solo el aviso de guardado', () => {
    const el = renderBlock(q({ yesReply: '', noReply: undefined }), makeCtx());
    opts(el)[0]!.click();
    expect(el.querySelector('.ask__msg')).toBeNull();
    expect(el.querySelector('.ask__saved')!.textContent).toContain('Tu respuesta quedó guardada');
    opts(el)[1]!.click();
    expect(el.querySelector('.ask__msg')).toBeNull();
    expect(el.textContent).not.toContain('undefined');
  });

  it('al pasar de una opción sin mensaje a otra con mensaje, el mensaje aparece y desaparece', () => {
    const el = renderBlock(q({ yesReply: '', noReply: 'Vale' }), makeCtx());
    opts(el)[0]!.click();
    expect(el.querySelector('.ask__msg')).toBeNull();
    opts(el)[1]!.click();
    expect(el.querySelector('.ask__msg')!.textContent).toBe('Vale');
    opts(el)[0]!.click();
    expect(el.querySelector('.ask__msg')).toBeNull();
  });

  it('un mensaje solo de espacios cuenta como vacío', () => {
    const el = renderBlock(q({ yesReply: '   ' }), makeCtx());
    opts(el)[0]!.click();
    expect(el.querySelector('.ask__msg')).toBeNull();
  });
});

describe('question: respuestas', () => {
  it('clic en Sí guarda con el id por defecto, marca aria-pressed y muestra mensaje y aviso de guardado', () => {
    const { answers } = memoryAnswers();
    const el = renderBlock(q(), makeCtx({ answers }));
    const [yes, no] = opts(el);
    yes!.click();
    expect(answers.set).toHaveBeenCalledTimes(1);
    expect(answers.set).toHaveBeenCalledWith('pregunta', 'yes');
    expect(yes!.getAttribute('aria-pressed')).toBe('true');
    expect(no!.getAttribute('aria-pressed')).toBe('false');
    expect(el.hasAttribute('data-answered')).toBe(true);
    const msg = el.querySelector('p.ask__msg')!;
    expect(msg.textContent).toBe('Entonces es una cita.');
    expect(msg.getAttribute('aria-live')).toBe('polite');
    expect(el.querySelector('.ask__saved')!.textContent).toContain('Tu respuesta quedó guardada');
    expect(el.querySelector('button.ask__change')!.textContent).toBe('Cambiar mi respuesta');
  });

  it('cambiar de Sí a No guarda con el id personalizado', () => {
    const { answers } = memoryAnswers();
    const el = renderBlock(q({ id: 'navidad' }), makeCtx({ answers }));
    const [yes, no] = opts(el);
    yes!.click();
    no!.click();
    expect(answers.set).toHaveBeenNthCalledWith(1, 'navidad', 'yes');
    expect(answers.set).toHaveBeenNthCalledWith(2, 'navidad', 'no');
    expect(yes!.getAttribute('aria-pressed')).toBe('false');
    expect(no!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.ask__msg')!.textContent).toBe('Está bien, igual te quiero.');
  });

  it('pulsar otra vez la opción ya elegida no hace nada nuevo', () => {
    vi.useFakeTimers();
    const { answers } = memoryAnswers();
    const el = renderBlock(q(), makeCtx({ answers }));
    document.body.append(el);
    opts(el)[0]!.click();
    const particles = burstCount(el);
    opts(el)[0]!.click();
    expect(answers.set).toHaveBeenCalledTimes(1);
    expect(burstCount(el)).toBe(particles);
  });

  it('restaura la respuesta guardada sin animación de ráfaga ni escribir de nuevo', () => {
    const { answers } = memoryAnswers({ pregunta: 'yes' });
    const el = renderBlock(q(), makeCtx({ answers }));
    const [yes, no] = opts(el);
    expect(answers.get).toHaveBeenCalledWith('pregunta');
    expect(el.hasAttribute('data-answered')).toBe(true);
    expect(yes!.getAttribute('aria-pressed')).toBe('true');
    expect(no!.getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector('.ask__msg')!.textContent).toBe('Entonces es una cita.');
    expect(burstCount(el)).toBe(0);
    expect(answers.set).not.toHaveBeenCalled();
  });

  it('restaura "No" con su mensaje', () => {
    const { answers } = memoryAnswers({ pregunta: 'no' });
    const el = renderBlock(q(), makeCtx({ answers }));
    expect(opts(el)[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('.ask__msg')!.textContent).toBe('Está bien, igual te quiero.');
  });

  it('"Cambiar mi respuesta" borra la respuesta, vuelve al estado sin responder y enfoca Sí', () => {
    const { answers } = memoryAnswers({ pregunta: 'no' });
    const el = renderBlock(q(), makeCtx({ answers }));
    document.body.append(el);
    el.querySelector<HTMLButtonElement>('button.ask__change')!.click();
    expect(answers.set).toHaveBeenCalledWith('pregunta', null);
    expect(el.hasAttribute('data-answered')).toBe(false);
    for (const b of opts(el)) expect(b.getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(opts(el)[0]);
    expect(el.querySelector('.ask__msg')).toBeNull();
  });

  it('sin ctx.answers funciona y guarda el estado en memoria', () => {
    const el = renderBlock(q(), makeCtx());
    expect(el.classList.contains('block--error')).toBe(false);
    opts(el)[1]!.click();
    expect(opts(el)[1]!.getAttribute('aria-pressed')).toBe('true');
    expect(el.hasAttribute('data-answered')).toBe(true);
    el.querySelector<HTMLButtonElement>('button.ask__change')!.click();
    expect(el.hasAttribute('data-answered')).toBe(false);
  });

  it('dentro de una carta recibe el mismo contexto de respuestas', () => {
    const { answers } = memoryAnswers();
    const el = renderBlock({ type: 'letter', content: 'x', blocks: [q({ id: 'dentro' })] }, makeCtx({ answers }));
    el.querySelector<HTMLButtonElement>('button.ask__opt--yes')!.click();
    expect(answers.set).toHaveBeenCalledWith('dentro', 'yes');
  });
});

describe('question: ráfaga de corazones', () => {
  const stubMatchMedia = (reduce: boolean) =>
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce && query.includes('reduce'), media: query }));

  it('Sí con movimiento permitido crea partículas decorativas que se retiran con el tiempo', () => {
    vi.useFakeTimers();
    stubMatchMedia(false);
    const el = renderBlock(q(), makeCtx());
    document.body.append(el);
    opts(el)[0]!.click();
    expect(burstCount(el)).toBeGreaterThan(0);
    for (const p of el.querySelectorAll('.ask__burst')) expect(p.getAttribute('aria-hidden')).toBe('true');
    vi.advanceTimersByTime(3000);
    expect(burstCount(el)).toBe(0);
  });

  it('No nunca lanza ráfaga', () => {
    vi.useFakeTimers();
    stubMatchMedia(false);
    const el = renderBlock(q(), makeCtx());
    opts(el)[1]!.click();
    expect(burstCount(el)).toBe(0);
  });

  it('sin ráfaga con prefers-reduced-motion', () => {
    stubMatchMedia(true);
    const el = renderBlock(q(), makeCtx());
    opts(el)[0]!.click();
    expect(burstCount(el)).toBe(0);
    expect(el.hasAttribute('data-answered')).toBe(true);
  });

  it('sin ráfaga cuando ella redujo los efectos (data-effects="off")', () => {
    stubMatchMedia(false);
    document.documentElement.dataset.effects = 'off';
    const el = renderBlock(q(), makeCtx());
    opts(el)[0]!.click();
    expect(burstCount(el)).toBe(0);
  });

  it('sin matchMedia (jsdom) no falla y sí hay ráfaga', () => {
    vi.useFakeTimers();
    expect(typeof window.matchMedia).not.toBe('function');
    const el = renderBlock(q(), makeCtx());
    opts(el)[0]!.click();
    expect(burstCount(el)).toBeGreaterThan(0);
  });

  it('si el bloque se separa del documento, el temporizador lo limpia igualmente y no queda nada pendiente', () => {
    vi.useFakeTimers();
    const el = renderBlock(q(), makeCtx());
    document.body.append(el);
    opts(el)[0]!.click();
    el.remove();
    vi.advanceTimersByTime(3000);
    expect(burstCount(el)).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cambiar la respuesta y volver a decir Sí no acumula partículas viejas', () => {
    vi.useFakeTimers();
    const el = renderBlock(q(), makeCtx());
    document.body.append(el);
    opts(el)[0]!.click();
    const first = burstCount(el);
    el.querySelector<HTMLButtonElement>('button.ask__change')!.click();
    opts(el)[0]!.click();
    expect(burstCount(el)).toBe(first);
    vi.advanceTimersByTime(3000);
    expect(burstCount(el)).toBe(0);
  });
});

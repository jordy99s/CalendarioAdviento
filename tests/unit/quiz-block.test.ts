// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scoreLine } from '../../src/blocks/quiz';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { blockSchemas, validateBlock } from '../../src/content/block-schema';
import type { Block } from '../../src/content/types';

type QuizBlock = Extract<Block, { type: 'quiz' }>;

function makeCtx(overrides: Partial<RenderContext> = {}): RenderContext {
  return { day: 18, resolveMedia: (src) => `/resolved/${src}`, openLightbox: vi.fn(), ...overrides };
}

const quiz = (extra: Partial<QuizBlock> = {}): Block => ({
  type: 'quiz',
  title: '¿Cuánto me conoce?',
  questions: [
    { question: '¿Dónde nos conocimos?', options: ['En la U', 'En Tinder', 'En una fiesta'], answer: 1, note: 'Bendito Tinder.' },
    { question: '¿Mi color favorito?', options: ['Azul', 'Rojo'], answer: 0 },
  ],
  doneText: 'La amo.',
  ...extra,
});

function mount(block: Block, ctx = makeCtx()): HTMLElement {
  const el = renderBlock(block, ctx);
  document.body.append(el);
  return el;
}

const opts = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('.quiz__opt'));
const next = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('.quiz__next')!;

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('esquema del quiz', () => {
  it('acepta de 1 a 10 preguntas con 2 a 4 opciones y una respuesta válida', () => {
    expect(validateBlock(quiz(), 'b')).toEqual([]);
    expect(validateBlock({ type: 'quiz', questions: [{ question: 'p', options: ['a', 'b', 'c', 'd'], answer: 3 }] }, 'b')).toEqual([]);
  });

  it('rechaza listas vacías o largas, opciones vacías y respuestas fuera de rango', () => {
    const q = { question: 'p', options: ['a', 'b'], answer: 0 };
    expect(validateBlock({ type: 'quiz', questions: [] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'quiz' }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'quiz', questions: Array.from({ length: 11 }, () => q) }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, options: ['a'] }] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, options: ['a', 'b', 'c', 'd', 'e'] }] }, 'b').length).toBeGreaterThan(0);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, options: ['a', ' '] }] }, 'b')).toEqual([
      'b.questions[0].options[1]: la opción B no puede estar vacía',
    ]);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, answer: 2 }] }, 'b').length).toBe(1);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, answer: 0.5 }] }, 'b').length).toBe(1);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, answer: '0' }] }, 'b').length).toBe(1);
    expect(validateBlock({ type: 'quiz', questions: [{ ...q, question: '' }] }, 'b').length).toBe(1);
    expect(validateBlock({ type: 'quiz', questions: ['hola'] }, 'b').length).toBeGreaterThan(0);
  });

  it('create() trae una pregunta con dos opciones vacías', () => {
    expect(blockSchemas.quiz.create()).toEqual({ type: 'quiz', questions: [{ question: '', options: ['', ''], answer: 0 }] });
  });
});

describe('bloque quiz', () => {
  it('muestra la primera pregunta con sus opciones y el progreso', () => {
    const el = mount(quiz());
    expect(el.querySelector('.quiz__title')?.textContent).toBe('¿Cuánto me conoce?');
    expect(el.querySelector('.quiz__progress')?.textContent).toBe('Pregunta 1 de 2');
    expect(el.querySelector('.quiz__question')?.textContent).toBe('¿Dónde nos conocimos?');
    expect(opts(el).map((b) => b.textContent)).toEqual(['AEn la U', 'BEn Tinder', 'CEn una fiesta']);
    expect(next(el).hidden).toBe(true);
    expect(el.querySelector<HTMLElement>('.quiz__feedback')!.hidden).toBe(true);
  });

  it('al acertar marca la correcta, bloquea las opciones y muestra la nota', () => {
    const el = mount(quiz());
    opts(el)[1]!.click();
    expect(opts(el).every((b) => b.disabled)).toBe(true);
    expect(opts(el)[1]!.classList.contains('is-correct')).toBe(true);
    expect(el.querySelector('.is-wrong')).toBeNull();
    expect(el.querySelector('.quiz__verdict')?.textContent).toBe('¡Exacto!');
    expect(el.querySelector('.quiz__note')?.textContent).toBe('Bendito Tinder.');
    expect(next(el).hidden).toBe(false);
    expect(next(el).textContent).toBe('Siguiente pregunta');
    expect(document.activeElement).toBe(next(el));
  });

  it('al fallar marca la suya y la correcta, y dice cuál era', () => {
    const el = mount(quiz());
    opts(el)[2]!.click();
    expect(opts(el)[2]!.classList.contains('is-wrong')).toBe(true);
    expect(opts(el)[1]!.classList.contains('is-correct')).toBe(true);
    expect(el.querySelector('.quiz__verdict')?.textContent).toBe('Casi… la respuesta era «En Tinder».');
  });

  it('un segundo toque no cambia la respuesta', () => {
    const el = mount(quiz());
    opts(el)[0]!.click();
    opts(el)[1]!.dispatchEvent(new MouseEvent('click'));
    expect(opts(el)[0]!.classList.contains('is-wrong')).toBe(true);
    expect(el.querySelectorAll('.quiz__verdict')).toHaveLength(1);
  });

  it('sin nota no muestra el párrafo de nota', () => {
    const el = mount(quiz());
    opts(el)[1]!.click();
    next(el).click();
    expect(el.querySelector('.quiz__progress')?.textContent).toBe('Pregunta 2 de 2');
    opts(el)[0]!.click();
    expect(el.querySelector('.quiz__note')).toBeNull();
    expect(next(el).textContent).toBe('Ver mi resultado');
  });

  it('al final muestra el puntaje, la frase, el mensaje y permite jugar otra vez', () => {
    const el = mount(quiz());
    opts(el)[1]!.click();
    next(el).click();
    opts(el)[1]!.click();
    next(el).click();
    expect(el.hasAttribute('data-done')).toBe(true);
    expect(el.querySelector<HTMLElement>('.quiz__progress')!.hidden).toBe(true);
    expect(el.querySelector('.quiz__score')?.textContent).toBe('1 de 2');
    expect(el.querySelector('.quiz__verdict-final')?.textContent).toBe(scoreLine(1, 2));
    expect(el.querySelector('.quiz__done')?.textContent).toBe('La amo.');
    expect(document.activeElement).toBe(el.querySelector('.quiz__result'));

    el.querySelector<HTMLButtonElement>('.quiz__again')!.click();
    expect(el.hasAttribute('data-done')).toBe(false);
    expect(el.querySelector('.quiz__progress')?.textContent).toBe('Pregunta 1 de 2');
    expect(opts(el).some((b) => b.disabled)).toBe(false);
    opts(el)[1]!.click();
    next(el).click();
    opts(el)[0]!.click();
    next(el).click();
    expect(el.querySelector('.quiz__score')?.textContent).toBe('2 de 2');
  });

  it('la frase del resultado depende del puntaje', () => {
    expect(scoreLine(5, 5)).toBe('¡Me conoce de memoria!');
    expect(scoreLine(3, 5)).toBe('¡Me conoce muy bien!');
    expect(scoreLine(1, 5)).toBe('Nos quedan muchos años para conocernos todavía más.');
  });

  it('el texto entra como texto, nunca como HTML', () => {
    const el = mount(quiz({ questions: [{ question: '<img src=x onerror=alert(1)>', options: ['<b>a</b>', 'b'], answer: 0 }] }));
    expect(el.querySelector('img')).toBeNull();
    expect(el.querySelector('b')).toBeNull();
    expect(el.querySelector('.quiz__question')?.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('sin preguntas o con una incompleta muestra el bloque de error', () => {
    const empty = mount({ type: 'quiz', questions: [] } as Block);
    expect(empty.querySelector('.quiz__opt')).toBeNull();
    const broken = mount({ type: 'quiz', questions: [{ question: 'p', options: ['a', 'b'], answer: 5 }] } as Block);
    expect(broken.querySelector('.quiz__opt')).toBeNull();
  });
});

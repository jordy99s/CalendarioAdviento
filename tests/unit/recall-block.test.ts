// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderBlock, type RenderContext } from '../../src/blocks/registry';
import { blockSchemas, validateBlock } from '../../src/content/block-schema';
import type { Block } from '../../src/content/types';

type RecallBlock = Extract<Block, { type: 'recall' }>;

const recall = (extra: Partial<RecallBlock> = {}): Block => ({
  type: 'recall', fromDay: '1', question: '¿Pasamos la Navidad juntos?',
  yesText: 'Gracias por decirme que sí.', noText: 'Igual la quiero.', emptyText: 'Hoy es 24.', ...extra,
});

function mount(block: Block, answerOf?: RenderContext['answerOf']): HTMLElement {
  return renderBlock(block, { day: 24, resolveMedia: (s) => s, openLightbox: vi.fn(), answerOf });
}
const reply = (el: HTMLElement) => el.querySelector('.recall__reply')?.textContent;

beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

describe('esquema de recordar una respuesta', () => {
  it('acepta un bloque completo, el mínimo y un identificador vacío', () => {
    expect(validateBlock(recall({ id: 'navidad' }), 'b')).toEqual([]);
    expect(validateBlock({ type: 'recall', fromDay: '25', question: 'p', yesText: 's', id: '' }, 'b')).toEqual([]);
  });

  it('rechaza días imposibles y textos obligatorios vacíos', () => {
    for (const fromDay of ['0', '26', '', 'uno', 1, undefined]) {
      expect(validateBlock({ type: 'recall', fromDay, question: 'p', yesText: 's' }, 'b')).toHaveLength(1);
    }
    expect(validateBlock(blockSchemas.recall.create(), 'b')).toHaveLength(2);
    expect(validateBlock(recall({ id: 'Con Mayúsculas' }), 'b')).toHaveLength(1);
  });
});

describe('bloque recordar una respuesta', () => {
  it('lee la respuesta del día y del identificador indicados', () => {
    const answerOf = vi.fn(() => 'yes' as const);
    mount(recall(), answerOf);
    expect(answerOf).toHaveBeenLastCalledWith(1, 'pregunta');
    mount(recall({ fromDay: '13', id: 'cine' }), answerOf);
    expect(answerOf).toHaveBeenLastCalledWith(13, 'cine');
    mount(recall({ id: '' }), answerOf);
    expect(answerOf).toHaveBeenLastCalledWith(1, 'pregunta');
  });

  it('muestra el texto del Sí, del No o el neutro', () => {
    const yes = mount(recall(), () => 'yes');
    expect(reply(yes)).toBe('Gracias por decirme que sí.');
    expect(yes.querySelector('.recall__answer')).not.toBeNull();
    const no = mount(recall(), () => 'no');
    expect(reply(no)).toBe('Igual la quiero.');
    expect(no.querySelector('.recall__answer')).toBeNull();
    const none = mount(recall(), () => null);
    expect(reply(none)).toBe('Hoy es 24.');
    expect(none.querySelector('.recall__answer')).toBeNull();
  });

  it('sin texto para el No o sin respuesta, nunca agradece un Sí que no dio', () => {
    expect(reply(mount(recall({ noText: ' ' }), () => 'no'))).toBe('Hoy es 24.');
    expect(reply(mount(recall({ noText: undefined, emptyText: undefined }), () => 'no'))).toBe('Hoy se la vuelvo a hacer, mi amor.');
  });

  it('en la vista previa del editor (sin respuestas) muestra la versión del Sí', () => {
    expect(reply(mount(recall()))).toBe('Gracias por decirme que sí.');
  });

  it('el texto entra como texto, y sin pregunta muestra el bloque de error', () => {
    const el = mount(recall({ question: '<img src=x>', yesText: '<b>x</b>' }), () => 'yes');
    expect(el.querySelector('img, b')).toBeNull();
    expect(mount(recall({ question: '' }), () => 'yes').classList.contains('block--error')).toBe(true);
  });
});

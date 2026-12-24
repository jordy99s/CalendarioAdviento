/**
 * Núcleo del registro de bloques. Los módulos de bloque importan solo de aquí
 * (nunca de registry.ts) para que el orden de importación no cree ciclos.
 */
import type { Block, BlockType, MediaImage } from '../content/types';
import { h } from '../ui/dom';

export interface RenderContext {
  day: number;
  /** Convierte una ruta de multimedia del contenido en una URL utilizable. */
  resolveMedia: (src: string) => string;
  /** Abre el visor ampliado. Las imágenes ya deben traer `src` resuelto; `trigger` recibe el foco al cerrar. */
  openLightbox: (images: MediaImage[], index: number, trigger?: HTMLElement | null) => void;
  /**
   * Respuestas guardadas del día (ya acotadas a `day`) para los bloques `question`.
   * Si falta (vista previa del editor), el bloque guarda su estado solo en memoria.
   */
  /** Zona horaria del calendario (las fechas del contenido se leen en esa hora). Por defecto, la del dispositivo. */
  timeZone?: string;
  answers?: {
    get(id: string): 'yes' | 'no' | null;
    set(id: string, value: 'yes' | 'no' | null): void;
  };
  /** Lee (sin cambiarla) la respuesta de una pregunta de otro día. Falta en la vista previa del editor. */
  answerOf?: (day: number, id: string) => 'yes' | 'no' | null;
}

export type BlockRenderer<T extends Block = Block> = (block: T, ctx: RenderContext) => HTMLElement;

export const BLOCK_ERROR_TEXT = 'Este pedacito de la sorpresa no se pudo mostrar.';

const renderers = new Map<string, BlockRenderer<never>>();

export function registerBlock<K extends BlockType>(
  type: K,
  renderer: BlockRenderer<Extract<Block, { type: K }>>,
): void {
  renderers.set(type, renderer as BlockRenderer<never>);
}

function errorBlock(): HTMLElement {
  return h('div', { class: 'block block--error', role: 'note' }, h('p', {}, BLOCK_ERROR_TEXT));
}

/** Renderiza un bloque. Nunca lanza: ante cualquier fallo devuelve un bloque de error amable. */
export function renderBlock(block: Block, ctx: RenderContext): HTMLElement {
  try {
    const type = (block as { type?: unknown } | null)?.type;
    const renderer = typeof type === 'string' ? (renderers.get(type) as BlockRenderer | undefined) : undefined;
    if (!renderer) throw new Error(`Tipo de bloque desconocido: ${String(type)}`);
    const el = renderer(block, ctx);
    if (!(el instanceof HTMLElement)) throw new Error('El renderer no devolvió un elemento');
    return el;
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[bloques] no se pudo mostrar un bloque', block, err);
    return errorBlock();
  }
}

export function renderBlocks(blocks: Block[], ctx: RenderContext): DocumentFragment {
  const fragment = document.createDocumentFragment();
  for (const block of blocks) fragment.append(renderBlock(block, ctx));
  return fragment;
}

/** Lo lanza un renderer cuando sus datos no se pueden mostrar; renderBlock lo convierte en bloque de error. */
export function fail(message: string): never {
  throw new Error(message);
}

/** Pie manuscrito opcional, común a varios bloques. */
export function caption(text: string | undefined): HTMLElement | null {
  return text ? h('figcaption', { class: 'hand block__caption' }, text) : null;
}

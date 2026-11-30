/**
 * Pequeño ayudante para construir DOM sin plantillas.
 *
 * Regla de seguridad: `h()` nunca interpreta marcado. Las strings siempre
 * entran como nodos de texto y las props que inyectarían HTML o manejadores
 * en línea (`innerHTML`, `outerHTML`, `srcdoc`, `onclick`…) se ignoran.
 * `html()` es la única puerta al marcado y solo debe recibir la salida ya
 * saneada de `renderMarkdown`.
 */

type Child = Node | string | null | undefined | false;

export type Props = Partial<Record<string, unknown>> & {
  class?: string;
  dataset?: Record<string, string>;
  on?: Partial<Record<string, EventListener>>;
};

const HANDLED = new Set(['innerhtml', 'outerhtml', 'insertadjacenthtml', 'srcdoc', 'dataset', 'class']);

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    const lower = key.toLowerCase();
    // `on` (mapa de manejadores) y cualquier atributo on* quedan fuera de los atributos.
    if (HANDLED.has(lower) || lower.startsWith('on')) continue;
    if (value === undefined || value === null || value === false) continue;
    el.setAttribute(key, value === true ? '' : String(value));
  }

  if (typeof props.class === 'string' && props.class) el.className = props.class;

  if (props.dataset) {
    for (const [k, v] of Object.entries(props.dataset)) el.dataset[k] = v;
  }

  if (props.on) {
    for (const [type, listener] of Object.entries(props.on)) {
      if (typeof listener === 'function') el.addEventListener(type, listener);
    }
  }

  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    el.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }

  return el;
}

/** Quita todos los hijos de un elemento. */
export function clear(el: Element): void {
  el.replaceChildren();
}

/**
 * Convierte marcado en un DocumentFragment (vía <template>, que no ejecuta
 * scripts ni carga recursos). Solo para la salida de `renderMarkdown`.
 */
export function html(markup: string): DocumentFragment {
  const tpl = document.createElement('template');
  tpl.innerHTML = markup;
  return tpl.content;
}

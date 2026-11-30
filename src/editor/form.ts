/**
 * Piezas de formulario del editor: campos de texto, Markdown con barra, YouTube con validación en vivo,
 * selector, campo de multimedia (subir / elegir / vista previa) y el almacén de errores por ruta.
 * Todo se construye con `h()`, que nunca interpreta marcado.
 */
import { renderMarkdown } from '../content/markdown';
import { safeExternalUrl } from '../content/url';
import { parseYouTubeId } from '../content/youtube';
import { h, html } from '../ui/dom';
import { applyMarkdownAction, type MarkdownAction } from './markdown-tools';

export type MediaKind = 'image' | 'video' | 'audio';

export const MEDIA_ACCEPT: Record<MediaKind, string> = {
  image: 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml,.jpg,.jpeg,.png,.webp,.gif,.svg',
  video: 'video/mp4,.mp4',
  audio: 'audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg',
};
const MEDIA_EXT: Record<MediaKind, readonly string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'],
  video: ['mp4'],
  audio: ['mp3', 'm4a', 'wav', 'ogg'],
};

export function mediaKindOf(src: string): MediaKind | null {
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src)?.[1]?.toLowerCase() ?? '';
  for (const kind of Object.keys(MEDIA_EXT) as MediaKind[]) if (MEDIA_EXT[kind].includes(ext)) return kind;
  return null;
}

/* ------------------------------------------------------------- errores -- */

export interface ErrorStore {
  set(errors: Map<string, string[]>): void;
  get(path: string): string[];
  /** Línea de error de un campo; se actualiza sola cuando cambian los errores. */
  slot(path: string): HTMLElement;
}

export function createErrorStore(): ErrorStore {
  let map = new Map<string, string[]>();
  const slots = new Set<HTMLElement>();

  function paint(el: HTMLElement): void {
    const path = el.dataset.errorFor ?? '';
    const messages = map.get(path) ?? [];
    el.textContent = messages.join(' · ');
    el.hidden = messages.length === 0;
    const field = el.closest('.ed-field');
    field?.classList.toggle('is-invalid', messages.length > 0);
    for (const control of field?.querySelectorAll<HTMLElement>('[data-path]') ?? []) {
      if (control.dataset.path !== path) continue;
      if (messages.length > 0) control.setAttribute('aria-invalid', 'true');
      else control.removeAttribute('aria-invalid');
    }
  }

  return {
    set(errors) {
      map = errors;
      for (const el of [...slots]) {
        if (!el.isConnected) slots.delete(el);
        else paint(el);
      }
    },
    get: (path) => map.get(path) ?? [],
    slot(path) {
      const el = h('p', { class: 'ed-field__error', role: 'alert', hidden: true, dataset: { errorFor: path } });
      slots.add(el);
      queueMicrotask(() => paint(el)); // ya está en el DOM: puede marcar el campo y sus controles
      return el;
    },
  };
}

/* ------------------------------------------------------------- entorno -- */

export interface FormEnv {
  day(): number;
  online(): boolean;
  /** El contenido cambió: marca "sin guardar" y programa la vista previa. */
  changed(): void;
  errors: ErrorStore;
  /** Ruta de multimedia del contenido → URL que el navegador puede cargar. */
  mediaUrl(src: string): string;
  /** Comprime (si es imagen), sube y devuelve la ruta guardada. Lanza con un mensaje legible. */
  upload(file: File, kind: MediaKind): Promise<string>;
  listMedia(): Promise<string[]>;
  toast(message: string, type?: 'ok' | 'error'): void;
}

/* ------------------------------------------------------------ utilidades -- */

let counter = 0;
export const uid = (prefix = 'ed'): string => `${prefix}-${++counter}`;

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

interface FieldShell {
  label: string;
  path: string;
  required?: boolean;
  help?: string;
}

/** Envoltorio común: etiqueta, control, ayuda y línea de error. */
function shell(env: FormEnv, opts: FieldShell, id: string, control: HTMLElement, extra: Array<HTMLElement | null> = []): HTMLElement {
  const helpId = `${id}-help`;
  return h(
    'div',
    { class: 'ed-field' },
    h(
      'label',
      { class: 'ed-field__label', for: id },
      opts.label,
      opts.required ? h('span', { class: 'ed-field__req', title: 'Obligatorio' }, ' *') : null,
    ),
    control,
    ...extra,
    opts.help ? h('p', { class: 'ed-field__help', id: helpId }, opts.help) : null,
    env.errors.slot(opts.path),
  );
}

/* ------------------------------------------------------------- texto -- */

export interface TextOptions extends FieldShell {
  value: string;
  onInput(value: string): void;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  inputMode?: 'url' | 'text';
}

export function textField(env: FormEnv, opts: TextOptions): HTMLElement {
  const id = uid();
  const control = opts.multiline
    ? h('textarea', { id, class: 'ed-input ed-textarea', rows: opts.rows ?? 3, placeholder: opts.placeholder, dataset: { path: opts.path } })
    : h('input', { id, class: 'ed-input', type: 'text', inputmode: opts.inputMode, placeholder: opts.placeholder, autocomplete: 'off', dataset: { path: opts.path } });
  control.value = opts.value;
  control.addEventListener('input', () => {
    opts.onInput(control.value);
    env.changed();
  });
  return shell(env, opts, id, control);
}

/** Campo de enlace con comprobación en vivo (solo http/https). */
export function urlField(env: FormEnv, opts: TextOptions): HTMLElement {
  const status = h('p', { class: 'ed-status', 'aria-live': 'polite' });
  const paint = (v: string): void => {
    status.className = 'ed-status';
    if (!v.trim()) status.textContent = '';
    else if (safeExternalUrl(v)) {
      status.textContent = '✓ Enlace válido';
      status.classList.add('is-ok');
    } else {
      status.textContent = '✗ Debe empezar con https:// o http://';
      status.classList.add('is-bad');
    }
  };
  const field = textField(env, { ...opts, inputMode: 'url', onInput: (v) => { opts.onInput(v); paint(v); } });
  field.querySelector('.ed-field__error')?.before(status);
  paint(opts.value);
  return field;
}

export function youtubeField(env: FormEnv, opts: TextOptions): HTMLElement {
  const status = h('p', { class: 'ed-status', 'aria-live': 'polite' });
  const paint = (v: string): void => {
    status.className = 'ed-status';
    if (!v.trim()) {
      status.textContent = '';
      return;
    }
    const id = parseYouTubeId(v);
    status.textContent = id ? `✓ ID detectado: ${id}` : '✗ URL no válida';
    status.classList.add(id ? 'is-ok' : 'is-bad');
  };
  const field = textField(env, { ...opts, inputMode: 'url', placeholder: 'https://www.youtube.com/watch?v=…', onInput: (v) => { opts.onInput(v); paint(v); } });
  field.querySelector('.ed-field__error')?.before(status);
  paint(opts.value);
  return field;
}

export interface SelectOptions extends FieldShell {
  value: string;
  options: string[];
  labels?: Record<string, string>;
  onInput(value: string): void;
}

export function selectField(env: FormEnv, opts: SelectOptions): HTMLElement {
  const id = uid();
  const control = h(
    'select',
    { id, class: 'ed-input', dataset: { path: opts.path } },
    ...opts.options.map((o) => h('option', { value: o }, opts.labels?.[o] ?? o)),
  );
  control.value = opts.options.includes(opts.value) ? opts.value : (opts.options[0] ?? '');
  control.addEventListener('change', () => {
    opts.onInput(control.value);
    env.changed();
  });
  return shell(env, opts, id, control);
}

/* ---------------------------------------------------------- Markdown -- */

const TOOLS: Array<{ action: MarkdownAction; text: string; label: string; cls: string }> = [
  { action: 'bold', text: 'B', label: 'Negrita', cls: 'is-bold' },
  { action: 'italic', text: 'I', label: 'Cursiva', cls: 'is-italic' },
  { action: 'link', text: '🔗', label: 'Enlace', cls: '' },
  { action: 'list', text: '•', label: 'Lista', cls: '' },
];

export function markdownField(env: FormEnv, opts: TextOptions): HTMLElement {
  const id = uid();
  const area = h('textarea', { id, class: 'ed-input ed-textarea', rows: opts.rows ?? 7, dataset: { path: opts.path } });
  area.value = opts.value;
  const preview = h('div', { class: 'ed-md__preview', 'aria-label': 'Vista previa del texto' });
  const paint = (): void => {
    preview.replaceChildren(html(renderMarkdown(area.value)));
    preview.hidden = area.value.trim() === '';
  };
  const toolbar = h(
    'div',
    { class: 'ed-md__bar', role: 'toolbar', 'aria-label': 'Formato del texto' },
    ...TOOLS.map((t) =>
      h(
        'button',
        {
          type: 'button',
          class: `ed-btn ed-btn--tool ${t.cls}`.trim(),
          title: t.label,
          'aria-label': t.label,
          on: {
            click: () => {
              const r = applyMarkdownAction(area.value, area.selectionStart, area.selectionEnd, t.action);
              area.value = r.value;
              area.focus();
              area.setSelectionRange(r.start, r.end);
              opts.onInput(area.value);
              paint();
              env.changed();
            },
          },
        },
        t.text,
      ),
    ),
  );
  area.addEventListener('input', () => {
    opts.onInput(area.value);
    paint();
    env.changed();
  });
  paint();
  return shell(env, opts, id, h('div', { class: 'ed-md' }, toolbar, area), [preview]);
}

/* -------------------------------------------------------- multimedia -- */

function mediaPreview(env: FormEnv, kind: MediaKind, src: string): HTMLElement {
  const box = h('div', { class: `ed-media__preview ed-media__preview--${kind}` });
  if (!src.trim()) {
    box.hidden = true;
    return box;
  }
  const url = env.mediaUrl(src);
  const fail = (): void => box.replaceChildren(h('p', { class: 'ed-status is-bad' }, '✗ No se pudo cargar este archivo (¿existe esa ruta?)'));
  if (kind === 'image') {
    const img = h('img', { alt: '', src: url, loading: 'lazy' });
    img.addEventListener('error', fail);
    box.append(img);
  } else if (kind === 'video') {
    const v = h('video', { src: url, controls: true, preload: 'metadata', playsinline: true });
    v.addEventListener('error', fail);
    box.append(v);
  } else {
    const a = h('audio', { src: url, controls: true, preload: 'metadata' });
    a.addEventListener('error', fail);
    box.append(a);
  }
  return box;
}

/** Diálogo para elegir entre la multimedia que ya existe del día. Devuelve la ruta o null. */
export function pickMedia(env: FormEnv, kind: MediaKind, returnFocus: HTMLElement | null): Promise<string | null> {
  return new Promise((resolve) => {
    const list = h('ul', { class: 'ed-picker__list' }, h('li', { class: 'ed-picker__empty' }, 'Cargando…'));
    const dialog = h(
      'dialog',
      { class: 'ed-dialog', 'aria-label': 'Elegir archivo del día' },
      h('h2', { class: 'ed-dialog__title' }, `Multimedia del día ${env.day()}`),
      list,
      h('div', { class: 'ed-dialog__actions' }, h('button', { type: 'button', class: 'ed-btn', on: { click: () => dialog.close() } }, 'Cancelar')),
    );
    let picked: string | null = null;
    dialog.addEventListener('close', () => {
      dialog.remove();
      returnFocus?.focus();
      resolve(picked);
    });
    document.body.append(dialog);
    dialog.showModal();
    env.listMedia().then(
      (files) => {
        const mine = files.filter((f) => mediaKindOf(f) === kind);
        list.replaceChildren(
          ...(mine.length === 0
            ? [h('li', { class: 'ed-picker__empty' }, 'Todavía no hay archivos de este tipo para este día. Sube uno.')]
            : mine.map((f) =>
                h(
                  'li',
                  {},
                  h(
                    'button',
                    { type: 'button', class: 'ed-picker__item', on: { click: () => { picked = f; dialog.close(); } } },
                    kind === 'image' ? h('img', { src: env.mediaUrl(f), alt: '', loading: 'lazy' }) : h('span', { class: 'ed-picker__icon', 'aria-hidden': 'true' }, kind === 'video' ? '🎬' : '🎵'),
                    h('span', { class: 'ed-picker__name' }, f.slice(f.lastIndexOf('/') + 1)),
                  ),
                ),
              )),
        );
      },
      () => list.replaceChildren(h('li', { class: 'ed-picker__empty' }, 'No se pudo leer la multimedia (¿el editor está conectado?).')),
    );
  });
}

export interface MediaOptions extends FieldShell {
  kind: MediaKind;
  value: string;
  onInput(value: string): void;
}

export function mediaField(env: FormEnv, opts: MediaOptions): HTMLElement {
  const id = uid();
  const input = h('input', { id, class: 'ed-input', type: 'text', autocomplete: 'off', placeholder: 'media/day-07/foto.jpg  ·  o una URL https', dataset: { path: opts.path } });
  input.value = opts.value;
  let preview = mediaPreview(env, opts.kind, opts.value);
  const refresh = (): void => {
    const next = mediaPreview(env, opts.kind, input.value);
    preview.replaceWith(next);
    preview = next;
  };
  const refreshSoon = debounce(refresh, 350);
  const status = h('span', { class: 'ed-status', 'aria-live': 'polite' });

  const file = h('input', { type: 'file', class: 'sr-only', accept: MEDIA_ACCEPT[opts.kind], tabindex: '-1', 'aria-hidden': 'true' });
  const uploadBtn = h('button', { type: 'button', class: 'ed-btn', on: { click: () => file.click() } }, '⬆ Subir');
  const pickBtn = h('button', { type: 'button', class: 'ed-btn', on: { click: () => void choose() } }, 'Elegir…');
  const clearBtn = h('button', { type: 'button', class: 'ed-btn ed-btn--quiet', on: { click: () => set('') } }, 'Quitar');

  const sync = (): void => {
    const off = !env.online();
    uploadBtn.disabled = off;
    pickBtn.disabled = off;
    for (const b of [uploadBtn, pickBtn]) b.title = off ? 'Requiere abrir el editor con "npm run editor"' : '';
    clearBtn.hidden = input.value === '';
  };

  function set(value: string): void {
    input.value = value;
    opts.onInput(value);
    refresh();
    sync();
    env.changed();
  }

  async function choose(): Promise<void> {
    const picked = await pickMedia(env, opts.kind, pickBtn);
    if (picked) set(picked);
  }

  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    uploadBtn.disabled = true;
    status.className = 'ed-status';
    status.textContent = 'Subiendo…';
    try {
      set(await env.upload(f, opts.kind));
      status.textContent = '';
    } catch (e) {
      status.textContent = '';
      env.toast((e as Error).message, 'error');
    } finally {
      sync();
    }
  });
  input.addEventListener('input', () => {
    opts.onInput(input.value);
    refreshSoon();
    sync();
    env.changed();
  });
  sync();

  const row = h('div', { class: 'ed-media__row' }, input, uploadBtn, pickBtn, clearBtn, file);
  return shell(env, opts, id, h('div', { class: 'ed-media' }, row, status, preview), []);
}

export function switchField(label: string, checked: boolean, texts: [string, string], onChange: (v: boolean) => void): HTMLElement {
  const id = uid();
  const box = h('input', { id, class: 'ed-switch__box', type: 'checkbox', role: 'switch' });
  box.checked = checked;
  const text = h('span', { class: 'ed-switch__text' }, checked ? texts[1] : texts[0]);
  box.addEventListener('change', () => {
    text.textContent = box.checked ? texts[1] : texts[0];
    onChange(box.checked);
  });
  return h('div', { class: 'ed-switch' }, h('span', { class: 'ed-field__label' }, label), h('label', { class: 'ed-switch__control', for: id }, box, h('span', { class: 'ed-switch__track', 'aria-hidden': 'true' }), text));
}

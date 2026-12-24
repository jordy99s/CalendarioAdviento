/**
 * Formularios generados desde `blockSchemas[type].fields`: un tipo de bloque nuevo aparece en el editor
 * sin tocar este archivo (solo hace falta una entrada en el esquema y un renderer).
 */
import {
  blockSchemas,
  CAKE_CANDLES,
  MAX_FLIP_CARDS,
  MAX_QUIZ_OPTIONS,
  MAX_QUIZ_QUESTIONS,
  MIN_QUIZ_OPTIONS,
  QUIZ_LETTERS,
  type FieldSpec,
} from '../content/block-schema';
import type { Block, BlockType, DayContent, FlipCard, MediaImage, QuizQuestion } from '../content/types';
import { h } from '../ui/dom';
import {
  markdownField,
  mediaField,
  selectField,
  switchField,
  textField,
  uid,
  urlField,
  youtubeField,
  type FormEnv,
} from './form';

const GLYPHS: Record<string, string> = {
  text: '¶',
  image: '🖼',
  gallery: '🗂',
  youtube: '▶',
  video: '🎬',
  audio: '🎵',
  letter: '✉',
  quote: '❝',
  question: '❓',
  coupon: '🎟️',
  cake: '🎂',
  counter: '⏳',
  flipcards: '🃏',
  quiz: '🎯',
  recall: '💭',
  link: '🔗',
};
const SELECT_LABELS: Record<string, string> = {
  normal: 'Normal',
  dedication: 'Dedicatoria',
  since: 'Tiempo desde una fecha',
  until: 'Cuenta regresiva hasta una fecha',
  ...Object.fromEntries(CAKE_CANDLES.map((n) => [n, n === '1' ? '1 velita' : `${n} velitas`])),
};
const QUIZ_ANSWER_LABELS: Record<string, string> = Object.fromEntries(QUIZ_LETTERS.map((l, i) => [String(i), `La opción ${l}`]));

type Rec = Record<string, unknown>;

function move<T>(items: T[], from: number, to: number): void {
  const [item] = items.splice(from, 1);
  if (item !== undefined) items.splice(to, 0, item);
}

interface ItemButtons {
  up: HTMLButtonElement;
  down: HTMLButtonElement;
  del: HTMLButtonElement;
}

/** ↑ ↓ 🗑 de una tarjeta; las flechas se desactivan en los extremos. */
function itemButtons(index: number, total: number, noun: string, on: { move(dir: -1 | 1): void; remove(): void }): ItemButtons {
  const btn = (act: string, text: string, label: string, click: () => void, disabled = false): HTMLButtonElement =>
    h('button', { type: 'button', class: 'ed-btn ed-btn--icon', title: label, 'aria-label': label, disabled, dataset: { act }, on: { click } }, text);
  return {
    up: btn('up', '↑', `Subir ${noun}`, () => on.move(-1), index === 0),
    down: btn('down', '↓', `Bajar ${noun}`, () => on.move(1), index === total - 1),
    del: btn('del', '🗑', `Eliminar ${noun}`, () => on.remove()),
  };
}

/** Tras re-renderizar, el foco vuelve al botón que se pulsó (o a su vecino si quedó desactivado). */
function refocus(list: HTMLElement, index: number, act: string): void {
  const card = list.querySelector<HTMLElement>(`:scope > [data-item="${index}"]`);
  const target = card?.querySelector<HTMLButtonElement>(`[data-act="${act}"]:not(:disabled)`) ?? card?.querySelector<HTMLButtonElement>('[data-act]:not(:disabled)');
  target?.focus();
}

/* ---------------------------------------------------------- image-list -- */

function imageListField(env: FormEnv, block: Rec, spec: FieldSpec, path: string): HTMLElement {
  if (!Array.isArray(block[spec.key])) block[spec.key] = [];
  const images = block[spec.key] as MediaImage[];
  const listPath = `${path}.${spec.key}`;
  const list = h('div', { class: 'ed-items' });
  const status = h('p', { class: 'ed-status', 'aria-live': 'polite' });

  function render(focus?: { index: number; act: string }): void {
    list.replaceChildren(
      ...images.map((img, i) => {
        const base = `${listPath}[${i}]`;
        const buttons = itemButtons(i, images.length, `la imagen ${i + 1}`, {
          move(dir) {
            move(images, i, i + dir);
            env.changed();
            render({ index: i + dir, act: dir < 0 ? 'up' : 'down' });
          },
          remove() {
            if (!confirm(`¿Quitar la imagen ${i + 1} de la galería?`)) return;
            images.splice(i, 1);
            env.changed();
            render({ index: Math.min(i, images.length - 1), act: 'del' });
          },
        });
        return h(
          'div',
          { class: 'ed-item', dataset: { item: String(i) } },
          h('div', { class: 'ed-item__head' }, h('strong', {}, `Imagen ${i + 1}`), h('span', { class: 'ed-actions' }, buttons.up, buttons.down, buttons.del)),
          mediaField(env, { label: 'Imagen', path: `${base}.src`, kind: 'image', required: true, value: img.src ?? '', onInput: (v) => { img.src = v; } }),
          textField(env, { label: 'Descripción (accesibilidad)', path: `${base}.alt`, value: img.alt ?? '', onInput: (v) => { img.alt = v; } }),
          textField(env, { label: 'Pie de foto', path: `${base}.caption`, value: img.caption ?? '', onInput: (v) => { img.caption = v; } }),
        );
      }),
    );
    if (focus) refocus(list, focus.index, focus.act);
  }

  const file = h('input', { type: 'file', class: 'sr-only', multiple: true, accept: 'image/jpeg,image/png,image/webp,image/gif,image/svg+xml', tabindex: '-1', 'aria-hidden': 'true' });
  const upload = h('button', { type: 'button', class: 'ed-btn', disabled: !env.online(), title: env.online() ? '' : 'Requiere abrir el editor con "npm run editor"', on: { click: () => file.click() } }, '⬆ Subir varias');
  file.addEventListener('change', async () => {
    const files = [...(file.files ?? [])];
    file.value = '';
    for (const [n, f] of files.entries()) {
      status.textContent = `Subiendo ${n + 1} de ${files.length}…`;
      try {
        images.push({ src: await env.upload(f, 'image') });
        env.changed();
        render();
      } catch (e) {
        env.toast((e as Error).message, 'error');
      }
    }
    status.textContent = '';
  });

  render();
  const id = uid();
  return h(
    'div',
    { class: 'ed-field ed-field--group', role: 'group', 'aria-labelledby': id },
    h('span', { class: 'ed-field__label', id }, spec.label, spec.required ? h('span', { class: 'ed-field__req' }, ' *') : null),
    list,
    h(
      'div',
      { class: 'ed-actions ed-actions--wrap' },
      h('button', { type: 'button', class: 'ed-btn', on: { click: () => { images.push({ src: '' }); env.changed(); render({ index: images.length - 1, act: 'up' }); } } }, '＋ Agregar imagen'),
      upload,
      file,
    ),
    status,
    env.errors.slot(listPath),
  );
}

/* ----------------------------------------------------------- card-list -- */

function cardListField(env: FormEnv, block: Rec, spec: FieldSpec, path: string): HTMLElement {
  if (!Array.isArray(block[spec.key])) block[spec.key] = [];
  const cards = block[spec.key] as FlipCard[];
  const listPath = `${path}.${spec.key}`;
  const list = h('div', { class: 'ed-items' });
  const add = h('button', { type: 'button', class: 'ed-btn' }, '＋ Agregar tarjeta');

  function render(focus?: { index: number; act: string }): void {
    add.disabled = cards.length >= MAX_FLIP_CARDS;
    add.title = add.disabled ? `Como máximo ${MAX_FLIP_CARDS} tarjetas` : '';
    list.replaceChildren(
      ...cards.map((card, i) => {
        const base = `${listPath}[${i}]`;
        const buttons = itemButtons(i, cards.length, `la tarjeta ${i + 1}`, {
          move(dir) {
            move(cards, i, i + dir);
            env.changed();
            render({ index: i + dir, act: dir < 0 ? 'up' : 'down' });
          },
          remove() {
            if (!confirm(`¿Quitar la tarjeta ${i + 1}?`)) return;
            cards.splice(i, 1);
            env.changed();
            render({ index: Math.min(i, cards.length - 1), act: 'del' });
          },
        });
        return h(
          'div',
          { class: 'ed-item', dataset: { item: String(i) } },
          h('div', { class: 'ed-item__head' }, h('strong', {}, `Tarjeta ${i + 1}`), h('span', { class: 'ed-actions' }, buttons.up, buttons.down, buttons.del)),
          textField(env, { label: 'Frente (lo que ve primero)', path: `${base}.front`, required: true, value: card.front ?? '', onInput: (v) => { card.front = v; } }),
          textField(env, { label: 'Reverso (al voltearla)', path: `${base}.back`, required: true, multiline: true, rows: 3, value: card.back ?? '', onInput: (v) => { card.back = v; } }),
          mediaField(env, { label: 'Foto en el frente (opcional)', path: `${base}.image`, kind: 'image', value: card.image ?? '', onInput: (v) => { if (v) card.image = v; else delete card.image; } }),
          textField(env, { label: 'Descripción de la foto (accesibilidad)', path: `${base}.alt`, value: card.alt ?? '', onInput: (v) => { if (v) card.alt = v; else delete card.alt; } }),
        );
      }),
    );
    if (focus) refocus(list, focus.index, focus.act);
  }

  add.addEventListener('click', () => {
    if (cards.length >= MAX_FLIP_CARDS) return;
    cards.push({ front: '', back: '' });
    env.changed();
    render({ index: cards.length - 1, act: 'up' });
  });

  render();
  const id = uid();
  return h(
    'div',
    { class: 'ed-field ed-field--group', role: 'group', 'aria-labelledby': id },
    h('span', { class: 'ed-field__label', id }, spec.label, spec.required ? h('span', { class: 'ed-field__req' }, ' *') : null),
    spec.help ? h('p', { class: 'ed-field__help' }, spec.help) : null,
    list,
    h('div', { class: 'ed-actions ed-actions--wrap' }, add),
    env.errors.slot(listPath),
  );
}

/* ----------------------------------------------------------- quiz-list -- */

/**
 * Las opciones vacías del final no se guardan (C y D son opcionales); la respuesta correcta se elige
 * por letra entre las opciones escritas.
 */
function quizListField(env: FormEnv, block: Rec, spec: FieldSpec, path: string): HTMLElement {
  if (!Array.isArray(block[spec.key])) block[spec.key] = [];
  const questions = block[spec.key] as QuizQuestion[];
  const listPath = `${path}.${spec.key}`;
  const list = h('div', { class: 'ed-items' });
  const add = h('button', { type: 'button', class: 'ed-btn' }, '＋ Agregar pregunta');

  function render(focus?: { index: number; act: string }): void {
    add.disabled = questions.length >= MAX_QUIZ_QUESTIONS;
    add.title = add.disabled ? `Como máximo ${MAX_QUIZ_QUESTIONS} preguntas` : '';
    list.replaceChildren(
      ...questions.map((q, i) => {
        const base = `${listPath}[${i}]`;
        if (!Array.isArray(q.options)) q.options = ['', ''];
        if (typeof q.answer !== 'number') q.answer = 0;
        const drafts = QUIZ_LETTERS.map((_, j) => q.options[j] ?? '');
        const answerSlot = h('div', {});
        const answerField = (): HTMLElement => {
          const count = Math.max(MIN_QUIZ_OPTIONS, q.options.length);
          const values = QUIZ_LETTERS.slice(0, count).map((_, j) => String(j));
          return selectField(env, {
            label: 'Respuesta correcta',
            path: `${base}.answer`,
            required: true,
            value: String(q.answer),
            options: values,
            labels: QUIZ_ANSWER_LABELS,
            onInput: (v) => { q.answer = Number(v); },
          });
        };
        const sync = (): void => {
          let n = drafts.length;
          while (n > MIN_QUIZ_OPTIONS && (drafts[n - 1] ?? '').trim() === '') n--;
          const before = q.options.length;
          q.options = drafts.slice(0, n);
          if (q.answer >= q.options.length) q.answer = 0;
          // La lista de la respuesta solo cambia cuando cambia el número de opciones.
          if (q.options.length !== before) answerSlot.replaceChildren(answerField());
        };
        answerSlot.append(answerField());
        const buttons = itemButtons(i, questions.length, `la pregunta ${i + 1}`, {
          move(dir) {
            move(questions, i, i + dir);
            env.changed();
            render({ index: i + dir, act: dir < 0 ? 'up' : 'down' });
          },
          remove() {
            if (!confirm(`¿Quitar la pregunta ${i + 1}?`)) return;
            questions.splice(i, 1);
            env.changed();
            render({ index: Math.min(i, questions.length - 1), act: 'del' });
          },
        });
        return h(
          'div',
          { class: 'ed-item', dataset: { item: String(i) } },
          h('div', { class: 'ed-item__head' }, h('strong', {}, `Pregunta ${i + 1}`), h('span', { class: 'ed-actions' }, buttons.up, buttons.down, buttons.del)),
          textField(env, { label: 'La pregunta', path: `${base}.question`, required: true, multiline: true, rows: 2, value: q.question ?? '', onInput: (v) => { q.question = v; } }),
          ...QUIZ_LETTERS.map((letter, j) =>
            textField(env, {
              label: j < MIN_QUIZ_OPTIONS ? `Opción ${letter}` : `Opción ${letter} (opcional)`,
              path: `${base}.options[${j}]`,
              required: j < MIN_QUIZ_OPTIONS,
              value: drafts[j] ?? '',
              onInput: (v) => {
                drafts[j] = v;
                sync();
              },
            }),
          ),
          answerSlot,
          textField(env, {
            label: 'Nota después de responder (opcional)',
            path: `${base}.note`,
            multiline: true,
            rows: 2,
            help: 'Aparece al responder, acierte o no. Por ejemplo, la historia detrás de la respuesta.',
            value: q.note ?? '',
            onInput: (v) => { if (v) q.note = v; else delete q.note; },
          }),
          env.errors.slot(`${base}.options`),
        );
      }),
    );
    if (focus) refocus(list, focus.index, focus.act);
  }

  add.addEventListener('click', () => {
    if (questions.length >= MAX_QUIZ_QUESTIONS) return;
    questions.push({ question: '', options: ['', ''], answer: 0 });
    env.changed();
    render({ index: questions.length - 1, act: 'up' });
  });

  render();
  const id = uid();
  return h(
    'div',
    { class: 'ed-field ed-field--group', role: 'group', 'aria-labelledby': id },
    h('span', { class: 'ed-field__label', id }, spec.label, spec.required ? h('span', { class: 'ed-field__req' }, ' *') : null),
    spec.help ? h('p', { class: 'ed-field__help' }, spec.help) : null,
    list,
    h('div', { class: 'ed-actions ed-actions--wrap' }, add),
    env.errors.slot(listPath),
  );
}

/* --------------------------------------------------------- campos de un bloque -- */

function fieldFor(env: FormEnv, block: Rec, spec: FieldSpec, path: string): HTMLElement {
  const fieldPath = `${path}.${spec.key}`;
  const common = { label: spec.label, path: fieldPath, required: spec.required, help: spec.help };
  const str = (): string => (typeof block[spec.key] === 'string' ? (block[spec.key] as string) : '');
  const set = (v: string): void => {
    block[spec.key] = v;
  };

  switch (spec.kind) {
    case 'text':
      return textField(env, { ...common, value: str(), onInput: set });
    case 'textarea':
      return textField(env, { ...common, value: str(), onInput: set, multiline: true, rows: 4 });
    case 'markdown':
      return markdownField(env, { ...common, value: str(), onInput: set, rows: spec.key === 'content' && block.type === 'letter' ? 10 : 7 });
    case 'url':
      return urlField(env, { ...common, value: str(), onInput: set });
    case 'youtube':
      return youtubeField(env, { ...common, value: str(), onInput: set });
    case 'image':
    case 'video':
    case 'audio':
      return mediaField(env, { ...common, kind: spec.kind, value: str(), onInput: set });
    case 'select':
      return selectField(env, { ...common, value: str() || (spec.options?.[0] ?? ''), options: spec.options ?? [], labels: SELECT_LABELS, onInput: set });
    case 'image-list':
      return imageListField(env, block, spec, path);
    case 'card-list':
      return cardListField(env, block, spec, path);
    case 'quiz-list':
      return quizListField(env, block, spec, path);
    case 'blocks': {
      if (!Array.isArray(block[spec.key])) block[spec.key] = [];
      const id = uid();
      return h(
        'div',
        { class: 'ed-field ed-field--group ed-field--nested', role: 'group', 'aria-labelledby': id },
        h('span', { class: 'ed-field__label', id }, spec.label),
        spec.help ? h('p', { class: 'ed-field__help' }, spec.help) : null,
        // Dentro de una carta no va otra carta ni un pastel; lo que revela un pastel sí puede ser una carta.
        blocksEditor(env, block[spec.key] as Block[], fieldPath, { exclude: block.type === 'cake' ? ['cake'] : ['letter', 'cake'] }),
        env.errors.slot(fieldPath),
      );
    }
    default:
      return h('p', { class: 'ed-field__help' }, `Campo no compatible: ${String((spec as FieldSpec).kind)}`);
  }
}

/* ------------------------------------------------------------ lista de bloques -- */

export function blocksEditor(env: FormEnv, blocks: Block[], path: string, opts: { exclude: readonly BlockType[] }): HTMLElement {
  const list = h('div', { class: 'ed-items ed-items--blocks' });

  function render(focus?: { index: number; act: string }): void {
    list.replaceChildren(
      ...blocks.map((block, i) => {
        const type = (block as { type: string }).type;
        const schema = Object.prototype.hasOwnProperty.call(blockSchemas, type) ? blockSchemas[type as BlockType] : null;
        const base = `${path}[${i}]`;
        const noun = `el bloque ${i + 1}`;
        const buttons = itemButtons(i, blocks.length, noun, {
          move(dir) {
            move(blocks, i, i + dir);
            env.changed();
            render({ index: i + dir, act: dir < 0 ? 'up' : 'down' });
          },
          remove() {
            if (!confirm(`¿Eliminar el bloque ${i + 1} (${schema?.label ?? type})? No se puede deshacer.`)) return;
            blocks.splice(i, 1);
            env.changed();
            render({ index: Math.min(i, blocks.length - 1), act: 'del' });
          },
        });
        const body = schema
          ? schema.fields.map((spec) => fieldFor(env, block as unknown as Rec, spec, base))
          : [h('p', { class: 'ed-field__error' }, `Tipo de bloque desconocido: ${type}`)];
        return h(
          'article',
          { class: `ed-card ed-card--${type}`, dataset: { item: String(i), type }, 'aria-label': `Bloque ${i + 1}: ${schema?.label ?? type}` },
          h(
            'header',
            { class: 'ed-card__head' },
            h('span', { class: 'ed-card__glyph', 'aria-hidden': 'true' }, GLYPHS[schema?.icon ?? type] ?? '▫'),
            h('strong', { class: 'ed-card__title' }, schema?.label ?? type),
            h('span', { class: 'ed-card__num' }, `#${i + 1}`),
            h('span', { class: 'ed-actions' }, buttons.up, buttons.down, buttons.del),
          ),
          h('div', { class: 'ed-card__body' }, ...body),
          env.errors.slot(base),
        );
      }),
    );
    if (blocks.length === 0) list.append(h('p', { class: 'ed-empty' }, 'Todavía no hay bloques. Agrega el primero con el botón de abajo.'));
    if (focus && blocks.length > 0) refocus(list, focus.index, focus.act);
  }

  const types = (Object.keys(blockSchemas) as BlockType[]).filter((t) => !opts.exclude.includes(t));
  const menu = h('details', { class: 'ed-add' }, h('summary', { class: 'ed-btn ed-btn--primary' }, '＋ Agregar bloque'));
  const options = h(
    'div',
    { class: 'ed-add__menu', role: 'group', 'aria-label': 'Tipo de bloque' },
    ...types.map((t) =>
      h(
        'button',
        {
          type: 'button',
          class: 'ed-add__item',
          on: {
            click: () => {
              blocks.push(blockSchemas[t].create());
              menu.open = false;
              env.changed();
              render();
              list.lastElementChild?.querySelector<HTMLElement>('input:not([type=file]), textarea, select')?.focus();
            },
          },
        },
        h('span', { 'aria-hidden': 'true' }, GLYPHS[blockSchemas[t].icon] ?? '▫'),
        blockSchemas[t].label,
      ),
    ),
  );
  menu.append(options);
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary')?.focus();
    }
  });

  render();
  return h('div', { class: 'ed-blocks' }, list, menu);
}

/* ------------------------------------------------------------------- el día -- */

/** Formulario del día: edita `day` en el sitio. `signaturePlaceholder` es la firma general del calendario. */
export function buildDayForm(env: FormEnv, day: DayContent, signaturePlaceholder: string, canPublish = true): HTMLElement {
  const rec = day as unknown as Rec;
  const optional = (key: 'subtitle' | 'preview' | 'signature') => (v: string): void => {
    rec[key] = v;
  };
  const stateSwitch = switchField('Estado', day.published, ['Borrador', 'Publicada'], (v) => {
    day.published = v;
    env.changed();
  });
  // Un día fuera del calendario (endDay / enableDay25) no se puede publicar; si ya lo estaba, sí se puede despublicar.
  const blocked = !canPublish && !day.published;
  if (blocked) {
    stateSwitch.querySelector('input')!.disabled = true;
    stateSwitch.append(h('p', { class: 'ed-field__help' }, 'Este día está fuera del calendario actual (revisa endDay / enableDay25 en calendar.json): solo se puede guardar como borrador.'));
  }
  return h(
    'div',
    { class: 'ed-form' },
    stateSwitch,
    textField(env, { label: 'Título', path: 'title', required: true, value: day.title, onInput: (v) => { day.title = v; } }),
    textField(env, { label: 'Subtítulo', path: 'subtitle', value: day.subtitle ?? '', onInput: optional('subtitle') }),
    textField(env, {
      label: 'Texto de previsualización',
      path: 'preview',
      value: day.preview ?? '',
      onInput: optional('preview'),
      help: 'Opcional. Se guarda para uso futuro; por ahora no se muestra en la casilla (esta muestra portada y título).',
    }),
    mediaField(env, { label: 'Portada', path: 'cover', kind: 'image', value: day.cover ?? '', onInput: (v) => { rec.cover = v; }, help: 'La foto de la casilla una vez abierta.' }),
    textField(env, { label: 'Firma', path: 'signature', value: day.signature ?? '', onInput: optional('signature'), placeholder: signaturePlaceholder, help: 'Si la dejas vacía se usa la firma general del calendario.' }),
    h('h2', { class: 'ed-section' }, 'Bloques'),
    env.errors.slot('blocks'),
    blocksEditor(env, day.blocks, 'blocks', { exclude: [] }),
  );
}

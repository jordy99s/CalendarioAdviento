/**
 * Declarative description of every block type: editor fields, defaults and validation.
 * Adding a new block type = one entry in `blockSchemas` here + one renderer in `src/blocks/`.
 */
import { ANSWER_ID, DEFAULT_ANSWER_ID, DEFAULT_CAKE_ID, DEFAULT_COUPON_ID } from './answer-id';
import { parseCounterDate } from './counter-date';
import type { Block, BlockType } from './types';
import { isSafeMediaPath, safeExternalUrl } from './url';
import { parseYouTubeId } from './youtube';

export interface FieldSpec {
  key: string;
  label: string;
  kind: 'text' | 'textarea' | 'markdown' | 'url' | 'youtube' | 'image' | 'video' | 'audio' | 'image-list' | 'card-list' | 'quiz-list' | 'select' | 'blocks';
  required?: boolean;
  options?: string[];
  help?: string;
}

export interface BlockSchema {
  type: BlockType;
  label: string;
  icon: string;
  fields: FieldSpec[];
  create(): Block;
  validate(raw: Record<string, unknown>, path: string): string[];
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const MEDIA_HINT = 'debe ser una ruta que empiece con "media/" (sin "..") o una URL https';

function text(raw: Record<string, unknown>, key: string, path: string, required: boolean): string[] {
  const v = raw[key];
  if (v === undefined || v === null) return required ? [`${path}.${key}: es obligatorio`] : [];
  if (typeof v !== 'string') return [`${path}.${key}: debe ser texto`];
  if (required && v.trim() === '') return [`${path}.${key}: no puede estar vacío`];
  return [];
}

function media(raw: Record<string, unknown>, key: string, path: string, required: boolean): string[] {
  const v = raw[key];
  if (v === undefined || v === null) return required ? [`${path}.${key}: es obligatorio`] : [];
  if (typeof v !== 'string') return [`${path}.${key}: debe ser texto`];
  if (!isSafeMediaPath(v)) return [`${path}.${key}: ${MEDIA_HINT}`];
  return [];
}

function imageEntry(raw: unknown, path: string): string[] {
  if (!isRecord(raw)) return [`${path}: debe ser un objeto`];
  return [...media(raw, 'src', path, true), ...text(raw, 'alt', path, false), ...text(raw, 'caption', path, false)];
}

function flipCard(raw: unknown, path: string): string[] {
  if (!isRecord(raw)) return [`${path}: debe ser un objeto con frente y reverso`];
  return [...text(raw, 'front', path, true), ...text(raw, 'back', path, true), ...media(raw, 'image', path, false), ...text(raw, 'alt', path, false)];
}

function quizQuestion(raw: unknown, path: string): string[] {
  if (!isRecord(raw)) return [`${path}: debe ser un objeto con pregunta, opciones y respuesta`];
  const errors = [...text(raw, 'question', path, true), ...text(raw, 'note', path, false)];
  const options = raw.options;
  if (!Array.isArray(options) || options.length < MIN_QUIZ_OPTIONS || options.length > MAX_QUIZ_OPTIONS) {
    errors.push(`${path}.options: debe tener de ${MIN_QUIZ_OPTIONS} a ${MAX_QUIZ_OPTIONS} opciones`);
    return errors;
  }
  options.forEach((o, i) => {
    if (typeof o !== 'string' || o.trim() === '') errors.push(`${path}.options[${i}]: la opción ${QUIZ_LETTERS[i]} no puede estar vacía`);
  });
  const answer = raw.answer;
  if (typeof answer !== 'number' || !Number.isInteger(answer) || answer < 0 || answer >= options.length) {
    errors.push(`${path}.answer: debe indicar cuál de las opciones es la correcta`);
  }
  return errors;
}

function answerId(raw: Record<string, unknown>, path: string): string[] {
  const id = raw.id;
  if (id === undefined || id === null || (typeof id === 'string' && ANSWER_ID.test(id))) return [];
  return [`${path}.id: debe tener de 1 a 40 caracteres: letras minúsculas sin acentos (a-z), números y guiones`];
}

/** Velitas del pastel: "1" … "9" (el editor las elige en una lista). */
export const CAKE_CANDLES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
export const COUNTER_DIRECTIONS = ['since', 'until'];
export const MAX_FLIP_CARDS = 12;
export const MAX_QUIZ_QUESTIONS = 10;
export const MIN_QUIZ_OPTIONS = 2;
export const MAX_QUIZ_OPTIONS = 4;
/** Letra de cada opción del quiz, en el editor y en la página. */
export const QUIZ_LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Validates a single block. Nested letters are rejected unless `allowLetter` is true, and nested
 * cakes unless `allowCake` is true (a cake only goes at the top level of a day).
 */
export function validateBlock(raw: unknown, path: string, opts: { allowLetter?: boolean; allowCake?: boolean } = {}): string[] {
  const allowLetter = opts.allowLetter ?? true;
  const allowCake = opts.allowCake ?? true;
  if (!isRecord(raw)) return [`${path}: debe ser un objeto`];
  const type = raw.type;
  if (typeof type !== 'string') return [`${path}.type: es obligatorio`];
  if (!Object.prototype.hasOwnProperty.call(blockSchemas, type)) {
    return [`${path}.type: tipo de bloque desconocido "${type}"`];
  }
  if (type === 'letter' && !allowLetter) return [`${path}.type: una carta no puede contener otra carta`];
  if (type === 'cake' && !allowCake) return [`${path}.type: el pastel solo puede ir suelto en el día, no dentro de otro bloque`];
  return blockSchemas[type as BlockType].validate(raw, path);
}

export const blockSchemas: Record<BlockType, BlockSchema> = {
  text: {
    type: 'text',
    label: 'Texto',
    icon: 'text',
    fields: [
      { key: 'content', label: 'Texto', kind: 'markdown', required: true, help: 'Admite **negrita**, *cursiva*, listas con "- " y citas con "> ".' },
      { key: 'style', label: 'Estilo', kind: 'select', options: ['normal', 'dedication'] },
    ],
    create: () => ({ type: 'text', content: '', style: 'normal' }),
    validate(raw, path) {
      const errors = text(raw, 'content', path, true);
      const style = raw.style;
      if (style !== undefined && style !== 'normal' && style !== 'dedication') {
        errors.push(`${path}.style: debe ser "normal" o "dedication"`);
      }
      return errors;
    },
  },
  image: {
    type: 'image',
    label: 'Imagen',
    icon: 'image',
    fields: [
      { key: 'src', label: 'Imagen', kind: 'image', required: true },
      { key: 'alt', label: 'Descripción (accesibilidad)', kind: 'text' },
      { key: 'caption', label: 'Pie de foto', kind: 'text' },
    ],
    create: () => ({ type: 'image', src: '' }),
    validate: (raw, path) => imageEntry(raw, path),
  },
  gallery: {
    type: 'gallery',
    label: 'Galería',
    icon: 'gallery',
    fields: [
      { key: 'images', label: 'Imágenes', kind: 'image-list', required: true },
      { key: 'caption', label: 'Pie de galería', kind: 'text' },
    ],
    create: () => ({ type: 'gallery', images: [] }),
    validate(raw, path) {
      const errors = text(raw, 'caption', path, false);
      const images = raw.images;
      if (!Array.isArray(images) || images.length === 0) {
        errors.push(`${path}.images: debe tener al menos una imagen`);
      } else {
        images.forEach((img, i) => errors.push(...imageEntry(img, `${path}.images[${i}]`)));
      }
      return errors;
    },
  },
  youtube: {
    type: 'youtube',
    label: 'Video de YouTube',
    icon: 'youtube',
    fields: [
      { key: 'url', label: 'Enlace de YouTube', kind: 'youtube', required: true, help: 'Acepta enlaces youtube.com, youtu.be y Shorts.' },
      { key: 'title', label: 'Título del video', kind: 'text' },
      { key: 'caption', label: 'Pie', kind: 'text' },
    ],
    create: () => ({ type: 'youtube', url: '' }),
    validate(raw, path) {
      const errors = [...text(raw, 'title', path, false), ...text(raw, 'caption', path, false)];
      const url = raw.url;
      if (typeof url !== 'string' || url.trim() === '') errors.push(`${path}.url: es obligatorio`);
      else if (parseYouTubeId(url) === null) errors.push(`${path}.url: no es una URL de YouTube válida`);
      return errors;
    },
  },
  video: {
    type: 'video',
    label: 'Video',
    icon: 'video',
    fields: [
      { key: 'src', label: 'Archivo de video (MP4)', kind: 'video', required: true },
      { key: 'poster', label: 'Imagen de portada', kind: 'image' },
      { key: 'caption', label: 'Pie', kind: 'text' },
    ],
    create: () => ({ type: 'video', src: '' }),
    validate: (raw, path) => [...media(raw, 'src', path, true), ...media(raw, 'poster', path, false), ...text(raw, 'caption', path, false)],
  },
  audio: {
    type: 'audio',
    label: 'Audio',
    icon: 'audio',
    fields: [
      { key: 'src', label: 'Archivo de audio', kind: 'audio', required: true },
      { key: 'title', label: 'Título', kind: 'text' },
      { key: 'caption', label: 'Pie', kind: 'text' },
    ],
    create: () => ({ type: 'audio', src: '' }),
    validate: (raw, path) => [...media(raw, 'src', path, true), ...text(raw, 'title', path, false), ...text(raw, 'caption', path, false)],
  },
  letter: {
    type: 'letter',
    label: 'Carta de amor',
    icon: 'letter',
    fields: [
      { key: 'greeting', label: 'Saludo', kind: 'text' },
      { key: 'content', label: 'Carta', kind: 'markdown', required: true },
      { key: 'signature', label: 'Firma', kind: 'text' },
      { key: 'blocks', label: 'Contenido dentro de la carta', kind: 'blocks', help: 'Fotos u otros bloques (sin otra carta).' },
    ],
    create: () => ({ type: 'letter', content: '' }),
    validate(raw, path) {
      const errors = [
        ...text(raw, 'greeting', path, false),
        ...text(raw, 'content', path, true),
        ...text(raw, 'signature', path, false),
      ];
      const inner = raw.blocks;
      if (inner !== undefined && inner !== null) {
        if (!Array.isArray(inner)) errors.push(`${path}.blocks: debe ser una lista`);
        else inner.forEach((b, i) => errors.push(...validateBlock(b, `${path}.blocks[${i}]`, { allowLetter: false, allowCake: false })));
      }
      return errors;
    },
  },
  question: {
    type: 'question',
    label: 'Pregunta',
    icon: 'question',
    fields: [
      { key: 'question', label: 'La pregunta', kind: 'textarea', required: true, help: 'Ella responde con dos botones, Sí o No, y su respuesta queda guardada en su teléfono.' },
      { key: 'eyebrow', label: 'Texto pequeño de arriba', kind: 'text', help: 'Por ejemplo: "Una pregunta para ti…". Si lo dejas vacío no se muestra.' },
      { key: 'yesLabel', label: 'Texto del botón Sí', kind: 'text', help: 'Si lo dejas vacío se usa "¡Sí!".' },
      { key: 'noLabel', label: 'Texto del botón No', kind: 'text', help: 'Si lo dejas vacío se usa "No".' },
      { key: 'yesReply', label: 'Mensaje si responde Sí', kind: 'textarea', help: 'Texto plano. Si lo dejas vacío solo aparece el aviso de que quedó guardada.' },
      { key: 'noReply', label: 'Mensaje si responde No', kind: 'textarea', help: 'Texto plano. Si lo dejas vacío solo aparece el aviso de que quedó guardada.' },
      {
        key: 'id',
        label: 'Identificador de la respuesta (avanzado)',
        kind: 'text',
        help: `Solo importa si este día tiene más de una pregunta: cada una necesita el suyo (letras minúsculas sin acentos, números y guiones; por defecto "${DEFAULT_ANSWER_ID}"). Si lo cambias después de publicar, su respuesta ya guardada se olvida.`,
      },
    ],
    create: () => ({ type: 'question', question: '', eyebrow: 'Una pregunta para ti…', yesLabel: '¡Sí!', noLabel: 'No', yesReply: '', noReply: '' }),
    validate(raw, path) {
      return [
        ...text(raw, 'question', path, true),
        ...text(raw, 'eyebrow', path, false),
        ...text(raw, 'yesLabel', path, false),
        ...text(raw, 'noLabel', path, false),
        ...text(raw, 'yesReply', path, false),
        ...text(raw, 'noReply', path, false),
        ...answerId(raw, path),
      ];
    },
  },
  coupon: {
    type: 'coupon',
    label: 'Cupón',
    icon: 'coupon',
    fields: [
      { key: 'title', label: 'Título del cupón', kind: 'text', required: true, help: 'Por ejemplo: "Vale por una cita". Ella lo canjea con un botón que luego queda inhabilitado.' },
      { key: 'eyebrow', label: 'Texto pequeño de arriba', kind: 'text' },
      { key: 'description', label: 'Qué incluye', kind: 'textarea' },
      { key: 'buttonLabel', label: 'Texto del botón', kind: 'text', help: 'Si lo dejas vacío se usa "Canjear".' },
      { key: 'redeemedReply', label: 'Mensaje al canjearlo', kind: 'textarea', help: 'El canje queda solo en su teléfono: aquí puedes pedirle que te mande una captura.' },
      {
        key: 'id',
        label: 'Identificador del cupón (avanzado)',
        kind: 'text',
        help: `Solo importa si este día tiene más de un cupón (por defecto "${DEFAULT_COUPON_ID}"). Si lo cambias después de publicar, el cupón vuelve a estar sin canjear.`,
      },
    ],
    create: () => ({ type: 'coupon', title: '' }),
    validate: (raw, path) => [
      ...text(raw, 'title', path, true),
      ...text(raw, 'eyebrow', path, false),
      ...text(raw, 'description', path, false),
      ...text(raw, 'buttonLabel', path, false),
      ...text(raw, 'redeemedReply', path, false),
      ...answerId(raw, path),
    ],
  },
  cake: {
    type: 'cake',
    label: 'Pastel de cumpleaños',
    icon: 'cake',
    fields: [
      { key: 'eyebrow', label: 'Texto pequeño de arriba', kind: 'text', help: 'Por ejemplo: "Hoy es su día, mi amor…". Si lo dejas vacío no se muestra.' },
      { key: 'title', label: 'Título antes de soplar', kind: 'text', help: 'Si lo dejas vacío se usa "Cierre los ojitos, pida un deseo y apague sus velitas".' },
      { key: 'candles', label: 'Velitas', kind: 'select', options: CAKE_CANDLES },
      { key: 'age', label: 'Edad (velas de número, opcional)', kind: 'text', help: 'Si escribes su edad (por ejemplo 25), en lugar de velitas van velas con forma de número.' },
      { key: 'doneTitle', label: 'Título al apagar las velitas', kind: 'text', help: 'Si lo dejas vacío se usa "¡Feliz cumpleaños, mi amor!".' },
      { key: 'wish', label: 'Mensaje al apagarlas', kind: 'textarea', help: 'Texto plano, debajo del título.' },
      {
        key: 'blocks',
        label: 'Lo que aparece al apagar las velitas',
        kind: 'blocks',
        help: 'Por ejemplo, su carta de cumpleaños o una foto. Queda escondido hasta que ella apaga todas las velitas.',
      },
      {
        key: 'id',
        label: 'Identificador del pastel (avanzado)',
        kind: 'text',
        help: `Solo importa si el día tiene más de un pastel (por defecto "${DEFAULT_CAKE_ID}"). Si lo cambias después de publicar, las velitas vuelven a estar encendidas.`,
      },
    ],
    create: () => ({
      type: 'cake',
      eyebrow: 'Hoy es su día, mi amor…',
      candles: '5',
      wish: 'Que se le cumpla todo lo que pidió.',
      blocks: [],
    }),
    validate(raw, path) {
      const errors = [
        ...text(raw, 'eyebrow', path, false),
        ...text(raw, 'title', path, false),
        ...text(raw, 'doneTitle', path, false),
        ...text(raw, 'wish', path, false),
        ...answerId(raw, path),
      ];
      const candles = raw.candles;
      if (candles !== undefined && candles !== null && !(typeof candles === 'string' && CAKE_CANDLES.includes(candles))) {
        errors.push(`${path}.candles: debe ser un número de velitas del "1" al "9"`);
      }
      const age = raw.age;
      if (age !== undefined && age !== null && !(typeof age === 'string' && /^(\d{1,3})?$/.test(age.trim()))) {
        errors.push(`${path}.age: escribe solo la edad en números, por ejemplo 25`);
      }
      const inner = raw.blocks;
      if (inner !== undefined && inner !== null) {
        if (!Array.isArray(inner)) errors.push(`${path}.blocks: debe ser una lista`);
        else inner.forEach((b, i) => errors.push(...validateBlock(b, `${path}.blocks[${i}]`, { allowLetter: true, allowCake: false })));
      }
      return errors;
    },
  },
  quote: {
    type: 'quote',
    label: 'Cita',
    icon: 'quote',
    fields: [
      { key: 'text', label: 'Frase', kind: 'textarea', required: true },
      { key: 'author', label: 'Autor', kind: 'text' },
    ],
    create: () => ({ type: 'quote', text: '' }),
    validate: (raw, path) => [...text(raw, 'text', path, true), ...text(raw, 'author', path, false)],
  },
  link: {
    type: 'link',
    label: 'Enlace',
    icon: 'link',
    fields: [
      { key: 'url', label: 'Dirección (https://…)', kind: 'url', required: true },
      { key: 'label', label: 'Texto del botón', kind: 'text', required: true },
      { key: 'description', label: 'Descripción', kind: 'text' },
    ],
    create: () => ({ type: 'link', url: '', label: '' }),
    validate(raw, path) {
      const errors = [...text(raw, 'label', path, true), ...text(raw, 'description', path, false)];
      const url = raw.url;
      if (typeof url !== 'string' || url.trim() === '') errors.push(`${path}.url: es obligatorio`);
      else if (safeExternalUrl(url) === null) errors.push(`${path}.url: debe ser una URL http o https válida`);
      return errors;
    },
  },
  counter: {
    type: 'counter',
    label: 'Contador de tiempo',
    icon: 'counter',
    fields: [
      { key: 'direction', label: 'Qué cuenta', kind: 'select', options: COUNTER_DIRECTIONS },
      {
        key: 'date',
        label: 'Fecha',
        kind: 'text',
        required: true,
        help: 'Escríbela como 2025-04-26 (año-mes-día). Si quieres, añade la hora: 2025-04-26 20:30. Se usa la hora de Managua.',
      },
      { key: 'eyebrow', label: 'Texto pequeño de arriba', kind: 'text' },
      { key: 'title', label: 'Título', kind: 'text', help: 'Por ejemplo: "Llevamos juntos…".' },
      { key: 'caption', label: 'Texto de abajo', kind: 'textarea' },
      { key: 'doneText', label: 'Mensaje al llegar la fecha (solo cuenta regresiva)', kind: 'text', help: 'Si lo dejas vacío se usa "¡Ya llegó el día!".' },
    ],
    create: () => ({ type: 'counter', direction: 'since', date: '' }),
    validate(raw, path) {
      const errors = [
        ...text(raw, 'eyebrow', path, false),
        ...text(raw, 'title', path, false),
        ...text(raw, 'caption', path, false),
        ...text(raw, 'doneText', path, false),
      ];
      if (parseCounterDate(raw.date) === null) {
        errors.push(`${path}.date: debe ser una fecha real con el formato AAAA-MM-DD (opcional: AAAA-MM-DD HH:MM)`);
      }
      if (raw.direction !== undefined && !COUNTER_DIRECTIONS.includes(raw.direction as string)) {
        errors.push(`${path}.direction: debe ser "since" (desde) o "until" (hasta)`);
      }
      return errors;
    },
  },
  flipcards: {
    type: 'flipcards',
    label: 'Tarjetas que se voltean',
    icon: 'flipcards',
    fields: [
      { key: 'title', label: 'Título', kind: 'text' },
      { key: 'intro', label: 'Texto de arriba', kind: 'textarea', help: 'Por ejemplo: "Toque cada tarjeta para descubrir lo que hay detrás".' },
      { key: 'cards', label: 'Tarjetas', kind: 'card-list', required: true, help: `De 1 a ${MAX_FLIP_CARDS}. El frente es lo que ve primero; al tocarla, se voltea y aparece el reverso.` },
      { key: 'doneText', label: 'Mensaje al voltearlas todas', kind: 'text', help: 'Si lo dejas vacío no se muestra nada.' },
    ],
    create: () => ({ type: 'flipcards', cards: [{ front: '', back: '' }, { front: '', back: '' }] }),
    validate(raw, path) {
      const errors = [...text(raw, 'title', path, false), ...text(raw, 'intro', path, false), ...text(raw, 'doneText', path, false)];
      const cards = raw.cards;
      if (!Array.isArray(cards) || cards.length === 0) errors.push(`${path}.cards: debe tener al menos una tarjeta`);
      else if (cards.length > MAX_FLIP_CARDS) errors.push(`${path}.cards: como máximo ${MAX_FLIP_CARDS} tarjetas`);
      else cards.forEach((c, i) => errors.push(...flipCard(c, `${path}.cards[${i}]`)));
      return errors;
    },
  },
  quiz: {
    type: 'quiz',
    label: 'Quiz de preguntas',
    icon: 'quiz',
    fields: [
      { key: 'title', label: 'Título', kind: 'text', help: 'Por ejemplo: "¿Cuánto me conoce?".' },
      { key: 'intro', label: 'Texto de arriba', kind: 'textarea' },
      {
        key: 'questions',
        label: 'Preguntas',
        kind: 'quiz-list',
        required: true,
        help: `De 1 a ${MAX_QUIZ_QUESTIONS}. Ella las responde una a una; al elegir, ve si acertó y cuál era la correcta. Al final ve su puntaje.`,
      },
      { key: 'doneText', label: 'Mensaje al final', kind: 'textarea', help: 'Aparece debajo del puntaje. Si lo dejas vacío no se muestra nada.' },
    ],
    create: () => ({ type: 'quiz', questions: [{ question: '', options: ['', ''], answer: 0 }] }),
    validate(raw, path) {
      const errors = [...text(raw, 'title', path, false), ...text(raw, 'intro', path, false), ...text(raw, 'doneText', path, false)];
      const questions = raw.questions;
      if (!Array.isArray(questions) || questions.length === 0) errors.push(`${path}.questions: debe tener al menos una pregunta`);
      else if (questions.length > MAX_QUIZ_QUESTIONS) errors.push(`${path}.questions: como máximo ${MAX_QUIZ_QUESTIONS} preguntas`);
      else questions.forEach((q, i) => errors.push(...quizQuestion(q, `${path}.questions[${i}]`)));
      return errors;
    },
  },
  recall: {
    type: 'recall',
    label: 'Recordar una respuesta',
    icon: 'recall',
    fields: [
      { key: 'fromDay', label: 'Día de la pregunta', kind: 'text', required: true, help: 'El número del día donde ella respondió, por ejemplo 1.' },
      { key: 'question', label: 'La pregunta que le hiciste', kind: 'textarea', required: true },
      { key: 'eyebrow', label: 'Texto pequeño de arriba', kind: 'text', help: 'Si lo dejas vacío se usa "¿Se acuerda de esta pregunta?".' },
      { key: 'yesText', label: 'Si respondió que sí', kind: 'textarea', required: true },
      { key: 'noText', label: 'Si respondió que no', kind: 'textarea', help: 'Si lo dejas vacío se usa el texto de abajo.' },
      { key: 'emptyText', label: 'Si no hay respuesta guardada', kind: 'textarea', help: 'Por si no contestó o abre el calendario en otro teléfono: que tenga sentido sin saber qué respondió.' },
      { key: 'id', label: 'Identificador de la pregunta (opcional)', kind: 'text', help: 'Solo si la pregunta original tenía uno.' },
    ],
    create: () => ({ type: 'recall', fromDay: '1', question: '', yesText: '' }),
    validate(raw, path) {
      const errors = [
        ...text(raw, 'question', path, true),
        ...text(raw, 'eyebrow', path, false),
        ...text(raw, 'yesText', path, true),
        ...text(raw, 'noText', path, false),
        ...text(raw, 'emptyText', path, false),
      ];
      // Vacío cuenta como "sin identificador": el editor deja "" al borrar el campo.
      if (raw.id !== '') errors.push(...answerId(raw, path));
      if (typeof raw.fromDay !== 'string' || !/^([1-9]|1\d|2[0-5])$/.test(raw.fromDay)) {
        errors.push(`${path}.fromDay: debe ser el número de un día, de "1" a "25"`);
      }
      return errors;
    },
  },
};

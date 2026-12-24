export interface ThemeColors { rose: string; blush: string; wine: string; red: string; cream: string; gold: string }
export interface CalendarConfig {
  id: string; title: string; subtitle: string; herName: string; signature: string;
  year: number; month: number; startDay: number; endDay: number; enableDay25: boolean;
  timezone: string; unlockTime: string;            // "HH:MM"
  order: 'chronological' | number[];
  buildLookaheadDays: number;
  welcome: { title: string; subtitle: string; paragraphs: string[]; signoff: string; button: string };
  messages: {
    locked: string[]; pending: string[]; available: string[]; secondary: string[];
    beforeStart: string; afterEnd: string; christmas: string;
    allOpened: { title: string; message: string };
  };
  music: { src: string | null; title: string };
  effects: { snow: boolean; lights: boolean; particles: boolean };
  theme: { colors: ThemeColors };
  /** Día del cumpleaños de ella: su casilla tiene un diseño y una apertura propios. */
  birthdayDay?: number;
}
export interface MediaImage { src: string; alt?: string; caption?: string }
export type Block =
  | { type: 'text'; content: string; style?: 'normal' | 'dedication' }
  | ({ type: 'image' } & MediaImage)
  | { type: 'gallery'; images: MediaImage[]; caption?: string }
  | { type: 'youtube'; url: string; title?: string; caption?: string }
  | { type: 'video'; src: string; poster?: string; caption?: string }
  | { type: 'audio'; src: string; title?: string; caption?: string }
  | { type: 'letter'; greeting?: string; content: string; signature?: string; blocks?: Block[] }
  | { type: 'quote'; text: string; author?: string }
  | { type: 'link'; url: string; label: string; description?: string }
  | {
      type: 'question'; question: string; eyebrow?: string; yesLabel?: string; noLabel?: string;
      yesReply?: string; noReply?: string; id?: string;
    }
  | {
      type: 'coupon'; title: string; eyebrow?: string; description?: string; buttonLabel?: string;
      redeemedReply?: string; id?: string;
    }
  | {
      type: 'cake'; eyebrow?: string; title?: string; doneTitle?: string; wish?: string;
      /** Número de velitas, de "1" a "9" (texto: el editor lo elige en una lista). */
      candles?: string;
      /** Si se escribe la edad, van velas con forma de número en lugar de velitas. */
      age?: string;
      /** Lo que aparece cuando apaga todas las velitas. */
      blocks?: Block[];
      id?: string;
    }
  | {
      type: 'counter';
      /** "AAAA-MM-DD" o "AAAA-MM-DD HH:MM", en la hora del calendario. */
      date: string;
      /** "since": tiempo que ha pasado desde la fecha (por defecto); "until": cuenta regresiva. */
      direction?: 'since' | 'until';
      eyebrow?: string; title?: string; caption?: string;
      /** Solo con "until": lo que se muestra cuando llega la fecha. */
      doneText?: string;
    }
  | {
      type: 'flipcards';
      title?: string; intro?: string;
      /** De 1 a 12 tarjetas; la imagen (opcional) va en el frente. */
      cards: FlipCard[];
      /** Mensaje al voltearlas todas. */
      doneText?: string;
    }
  | {
      type: 'quiz';
      title?: string; intro?: string;
      /** De 1 a 10 preguntas de opción múltiple, una a la vez. */
      questions: QuizQuestion[];
      /** Mensaje al final, debajo del puntaje. */
      doneText?: string;
    }
  | {
      type: 'recall';
      /** Día de la pregunta que se recuerda, de "1" a "25" (texto, como lo escribe el editor). */
      fromDay: string;
      question: string; eyebrow?: string;
      yesText: string; noText?: string;
      /** Si no la respondió, o abrió el calendario en otro teléfono. */
      emptyText?: string;
      /** El mismo identificador de la pregunta original, si tenía uno. */
      id?: string;
    };
export interface FlipCard { front: string; back: string; image?: string; alt?: string }
export interface QuizQuestion {
  question: string;
  /** De 2 a 4 opciones. */
  options: string[];
  /** Posición de la opción correcta (0 = la primera). */
  answer: number;
  /** Se muestra después de responder (acierte o no). */
  note?: string;
}
export type BlockType = Block['type'];
export interface DayContent {
  day: number; published: boolean; title: string; subtitle?: string;
  cover?: string; preview?: string; blocks: Block[]; signature?: string;
}
export interface ManifestEntry { day: number; file: string; version: string; title: string; subtitle?: string; cover?: string; preview?: string }
export interface Manifest { calendarId: string; generatedAt: string; days: ManifestEntry[] }
export type ValidationResult<T> = { ok: true; value: T; errors: [] ; warnings: string[] } | { ok: false; errors: string[]; warnings: string[] };

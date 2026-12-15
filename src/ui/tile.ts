import { resolveMediaUrl } from '../content/loader';
import type { CalendarConfig, ManifestEntry } from '../content/types';
import { pickMessage } from '../core/messages';
import type { DayState } from '../core/state';
import { lastDay, unlockInstant } from '../core/time';
import { formatRemainingLong } from './countdown';
import { h } from './dom';
import { birthdayArt, type BirthdayPart } from './birthday-art';
import { icon } from './icons';
import { ui } from './strings';

export type TileVariant = 'gift' | 'envelope' | 'window' | 'tag' | 'final' | 'birthday';

const ROTATION: readonly TileVariant[] = ['gift', 'envelope', 'window', 'tag'];

/**
 * El último día es siempre "final" y el de su cumpleaños (`birthdayDay`), "birthday"; el resto rota
 * entre cuatro diseños para que la rejilla no sea uniforme.
 */
export function tileVariant(day: number, config: CalendarConfig): TileVariant {
  if (day === lastDay(config)) return 'final';
  if (day === config.birthdayDay) return 'birthday';
  return ROTATION[(((day - 1) % 4) + 4) % 4] ?? 'gift';
}

export interface TileOptions {
  variant: TileVariant;
  /**
   * Solo se lee para casillas abiertas. Las bloqueadas, las pendientes y las disponibles
   * nunca usan título, portada ni vista previa (spec §8, regla 9).
   */
  entry?: ManifestEntry;
  openedAt?: Date | null;
  config: CalendarConfig;
  now: Date;
  onActivate: (day: number, el: HTMLElement) => void;
}

/** Elementos decorativos de cada diseño; el aspecto lo pone tiles.css. */
const ART: Record<TileVariant, readonly string[]> = {
  gift: ['lid', 'ribbon', 'bow', 'knot'],
  envelope: ['body', 'pocket', 'flap'],
  window: ['frame', 'glass', 'snow', 'sill'],
  tag: ['thread', 'tag', 'stamp'],
  final: ['lid', 'ribbon', 'band', 'bow', 'knot'],
  birthday: ['flags', 'balloons', 'cake', 'sub'],
};

/** Piezas decorativas de un diseño; también las usa la secuencia de apertura (opening.ts). */
export function renderTileArt(variant: TileVariant): HTMLElement {
  const wrap = h('span', { class: 'tile__art', 'aria-hidden': 'true' });
  for (const part of ART[variant]) {
    const piece = h('i', { class: `art art--${part}` });
    if (variant === 'tag' && part === 'stamp') piece.append(icon('heartFilled', { size: 12 }));
    if (variant === 'final' && part === 'knot') piece.append(icon('star', { size: 22 }));
    if (variant === 'birthday') {
      if (part === 'sub') piece.textContent = ui.birthdaySub;
      else piece.append(birthdayArt(part as BirthdayPart));
    }
    wrap.append(piece);
  }
  return wrap;
}

function sparkles(): HTMLElement[] {
  return [0, 1, 2].map((i) => h('span', { class: `tile__spark tile__spark--${i}`, 'aria-hidden': 'true' }, icon('sparkle', { size: 14 })));
}

/** Inclinación fija de cada Polaroid (−1.6° … +1.6°), para que no parezcan puestas con regla. */
function tiltFor(day: number): string {
  return `${(((day * 7) % 5) - 2) * 0.8}deg`;
}

function label(day: number, state: DayState, opts: TileOptions): string {
  switch (state) {
    case 'locked': {
      const ms = unlockInstant(day, opts.config).getTime() - opts.now.getTime();
      return ui.tileLocked(day, formatRemainingLong(ms));
    }
    case 'available':
      return ui.tileAvailable(day);
    case 'opened':
      return opts.entry?.title ? ui.tileOpened(day, opts.entry.title) : `Día ${day}, abierto`;
    case 'pending':
      return ui.tilePending(day);
  }
}

function polaroid(day: number, entry: ManifestEntry | undefined): HTMLElement[] {
  const pic = h('span', { class: 'tile__pic' });
  const photo = h('span', { class: 'tile__photo' }, pic);
  const fallback = (): void => {
    pic.replaceChildren(h('span', { class: 'tile__photo-empty' }, icon('heartFilled', { size: 30 })));
  };
  if (entry?.cover) {
    const img = h('img', {
      class: 'tile__img',
      src: resolveMediaUrl(entry.cover),
      alt: '',
      loading: 'lazy',
      decoding: 'async',
      draggable: 'false',
    });
    img.addEventListener('error', fallback);
    pic.append(img);
  } else {
    fallback();
  }
  photo.append(
    h('span', { class: 'tile__corner num' }, String(day)),
    h('span', { class: 'tile__badge', 'aria-hidden': 'true' }, icon('heartFilled', { size: 13 })),
  );
  return [photo, h('span', { class: 'tile__caption hand' }, entry?.title ?? '')];
}

export function renderTile(day: number, state: DayState, opts: TileOptions): HTMLButtonElement {
  const { variant } = opts;
  // En el sobre disponible el número va grabado en el sello de cera; en el resto, en lámina dorada.
  const numClass =
    state === 'available' && variant === 'envelope' ? 'tile__num num seal' : 'tile__num num foil-text';
  const num = h('span', { class: numClass }, String(day));

  const el = h('button', {
    type: 'button',
    class: `tile tile--${state} tile--${variant}`,
    'aria-label': label(day, state, opts),
    dataset: {
      day: String(day),
      state,
      variant,
      // firma para que la vista solo reemplace lo que cambió
      sig: `${state}|${label(day, state, opts)}|${state === 'opened' ? (opts.entry?.cover ?? '') : ''}`,
    },
    style: `--tilt:${tiltFor(day)};--d:${day}`,
  });

  switch (state) {
    case 'locked':
      el.append(renderTileArt(variant), num, h('span', { class: 'tile__lock', 'aria-hidden': 'true' }, icon('lock', { size: 16 })));
      break;
    case 'available':
      el.append(
        renderTileArt(variant),
        num,
        h('span', { class: 'tile__label hand' }, variant === 'birthday' ? ui.birthdayAvailable : pickMessage(opts.config.messages.available, 0)),
        ...sparkles(),
      );
      break;
    case 'pending':
      el.append(
        num,
        h('span', { class: 'tile__mark', 'aria-hidden': 'true' }, icon('pen', { size: 16 })),
        h('span', { class: 'tile__note hand' }, pickMessage(opts.config.messages.pending, day)),
      );
      break;
    case 'opened':
      el.append(...polaroid(day, opts.entry));
      break;
  }

  el.addEventListener('click', () => opts.onActivate(day, el));
  return el;
}

/** Sacudida suave (±3°, 400 ms) de una casilla bloqueada. */
const NUDGE_FALLBACK_MS = 500;
const nudgeCleanup = new WeakMap<HTMLElement, () => void>();

export function nudge(el: HTMLElement): void {
  nudgeCleanup.get(el)?.(); // una pulsación repetida reinicia la sacudida y sus guardas
  el.classList.remove('tile--nudge');
  void el.offsetWidth; // reinicia la animación si se pulsa varias veces seguidas
  el.classList.add('tile--nudge');
  let timer: ReturnType<typeof setTimeout>;
  const done = (e?: AnimationEvent): void => {
    if (e && e.target !== el) return;
    el.classList.remove('tile--nudge');
    el.removeEventListener('animationend', done);
    clearTimeout(timer);
    nudgeCleanup.delete(el);
  };
  el.addEventListener('animationend', done, { once: true });
  // Con movimiento reducido no hay animación y `animationend` nunca llega: la clase no puede quedarse pegada.
  timer = setTimeout(() => done(), NUDGE_FALLBACK_MS);
  nudgeCleanup.set(el, () => {
    el.removeEventListener('animationend', done);
    clearTimeout(timer);
  });
}

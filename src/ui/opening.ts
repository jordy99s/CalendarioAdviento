/**
 * La secuencia de apertura de una sorpresa: el momento emocional de la app.
 *
 *   1. balanceo (la cajita "pide" que la abran)                 450 ms
 *   2. el lazo se desata y la tapa se levanta / se rompe el sello /
 *      se abre la solapa / se abren las hojas de la ventana      550 ms
 *   3. corazones y destellos (no bloquea)
 *   4. el contenido sube desde abajo                              400 ms   (lo hace `enterContent`)
 *
 * El escenario reutiliza el dibujo de la casilla (tile.ts + tiles.css), a gran tamaño.
 * Con movimiento reducido o efectos apagados solo hay un fundido de 200 ms.
 * Todo se anima con Web Animations (transform/opacity); si el navegador no las tiene, la
 * secuencia se salta sola y el contenido aparece directamente.
 */
import { h } from './dom';
import { burstParticles, confettiRain } from './effects';
import { ui } from './strings';
import { renderTileArt, type TileVariant } from './tile';

export interface OpeningOptions {
  reducedMotion: boolean;
  isFinal: boolean;
  /** Número del día; se dibuja en la etiqueta, el sello o la lámina de la caja. */
  day?: number;
  /** `config.effects.particles`; con `false` no hay corazones ni destellos al abrir (por defecto sí). */
  particles?: boolean;
}

interface Timing {
  sway: number;
  open: number;
  exit: number;
  reveal: number;
}

const NORMAL: Timing = { sway: 450, open: 550, exit: 200, reveal: 400 };
/** El día final se toma más tiempo: caja dorada, lazo grande y 40 partículas. */
const FINAL: Timing = { sway: 600, open: 900, exit: 250, reveal: 600 };
const FADE_MS = 200;
const EASE = 'cubic-bezier(.22,.8,.3,1)';

export const timingFor = (isFinal: boolean): Timing => (isFinal ? FINAL : NORMAL);

/** Duración total percibida (balanceo + apertura + salida del escenario + entrada del contenido). */
export function openingDuration(isFinal: boolean): number {
  const t = timingFor(isFinal);
  return t.sway + t.open + t.exit + t.reveal;
}

/** Cuánta luz deja salir cada diseño (en el sobre, poca: no debe teñir la carta). */
const LIGHT: Record<TileVariant, number> = { gift: 1, envelope: 0.28, window: 0.6, tag: 1, final: 0.9, birthday: 0.8 };

/** El cumpleaños se toma el mismo tiempo que la caja final: es la otra sorpresa grande. */
/** Cuánto se queda "Hoy es su día…" en pantalla después de abrirse la casilla. */
const BIRTHDAY_HOLD_MS = 1100;

const isBig = (variant: TileVariant, isFinal: boolean): boolean => isFinal || variant === 'birthday';

/** Resuelve cuando todas terminan o, como tarde, un poco después de lo que deberían tardar. */
async function untilDone(animations: Animation[]): Promise<void> {
  const longest = Math.max(0, ...animations.map((a) => Number(a.effect?.getComputedTiming?.().endTime ?? 0)));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cap = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, longest + 700);
  });
  await Promise.race([Promise.all(animations.map((a) => a.finished.catch(() => undefined))), cap]);
  clearTimeout(timer);
}

type Adder = (el: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) => void;

function seal(day: number | undefined): HTMLElement {
  // Sello partido en dos mitades que comparten el mismo relieve de cera.
  const text = String(day ?? '');
  const half = (side: 'l' | 'r'): HTMLElement => h('span', { class: `opening__seal-half opening__seal-half--${side}` }, h('span', { class: 'opening__seal-num' }, text));
  return h('span', { class: 'tile__num num opening__seal' }, half('l'), half('r'));
}

function draw(stage: HTMLElement, variant: TileVariant, opts: OpeningOptions): { frame: HTMLElement; tile: HTMLElement; skip: HTMLButtonElement } {
  const num =
    variant === 'envelope'
      ? seal(opts.day)
      : h('span', { class: 'tile__num num foil-text' }, String(opts.day ?? ''));
  const art = renderTileArt(variant);

  if (variant === 'envelope') {
    // La carta asoma entre el fondo del sobre y el bolsillo.
    art.insertBefore(h('i', { class: 'art art--note' }), art.querySelector('.art--pocket'));
  }
  if (variant === 'window') {
    // Dos hojas del mismo cristal escarchado: al abrirse giran sobre sus bisagras.
    const glass = art.querySelector('.art--glass');
    for (const side of ['l', 'r'] as const) {
      const sash = glass?.cloneNode(true) as HTMLElement | undefined;
      if (!sash) continue;
      sash.classList.add('art--sash', `art--sash-${side}`);
      art.append(sash);
    }
  }

  const tile = h('div', { class: `tile tile--available tile--${variant} opening__tile`, 'aria-hidden': 'true' }, art, h('i', { class: 'opening__light' }), num);
  const frame = h('div', { class: 'opening__frame' }, tile);
  const skip = h('button', { type: 'button', class: 'btn btn--ghost opening__skip' }, ui.skip);

  stage.classList.add('opening', `opening--${variant}`);
  stage.classList.toggle('opening--final', opts.isFinal);
  stage.replaceChildren(h('span', { class: 'opening__glow', 'aria-hidden': 'true' }));
  if (isBig(variant, opts.isFinal)) stage.append(h('span', { class: 'opening__rays', 'aria-hidden': 'true' }));
  if (variant === 'birthday') stage.append(h('p', { class: 'opening__note hand', 'aria-hidden': 'true' }, ui.birthdayOpening));
  stage.append(frame, h('p', { class: 'sr-only', role: 'status' }, ui.opening), skip);
  return { frame, tile, skip };
}

/** Qué se mueve en cada diseño durante el paso 2. `ms` es la duración del paso. */
function openVariant(variant: TileVariant, tile: HTMLElement, ms: number, add: Adder): void {
  const q = (selector: string): Element | null => tile.querySelector(selector);
  const num = q('.tile__num');
  // Desde dentro sale luz; la etiqueta y el número se despiden enseguida.
  add(q('.opening__light'), [{ opacity: 0 }, { opacity: LIGHT[variant] }], { duration: ms * 0.7, delay: ms * 0.25 });
  add(num, [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.7 }], { duration: ms * 0.5 });

  switch (variant) {
    case 'gift': {
      add(q('.art--bow'), [{ transform: 'translateY(0) scale(1) rotate(0deg)', opacity: 1 }, { transform: 'translateY(-70%) scale(1.18) rotate(-10deg)', opacity: 0 }], { duration: ms * 0.6 });
      add(q('.art--knot'), [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0.2)', opacity: 0 }], { duration: ms * 0.4 });
      add(q('.art--ribbon'), [{ opacity: 1, transform: 'scaleX(1)' }, { opacity: 0, transform: 'scaleX(0.15)' }], { duration: ms * 0.6, delay: ms * 0.15 });
      add(q('.art--lid'), [{ transform: 'translateY(0) rotate(0deg)', opacity: 1 }, { transform: 'translateY(-85%) rotate(-7deg)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-130%) rotate(-9deg)', opacity: 0 }], { duration: ms * 0.85, delay: ms * 0.15 });
      break;
    }
    case 'envelope': {
      add(q('.opening__seal-half--l'), [{ transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }, { transform: 'translate(-70%, 55%) rotate(-32deg)', opacity: 0 }], { duration: ms * 0.5 });
      add(q('.opening__seal-half--r'), [{ transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }, { transform: 'translate(70%, 55%) rotate(32deg)', opacity: 0 }], { duration: ms * 0.5 });
      // Al pasar la vertical la solapa se esconde detrás del fondo y de la carta (z-index).
      add(
        q('.art--flap'),
        [
          { transform: 'perspective(700px) rotateX(0deg)', zIndex: 1 },
          { transform: 'perspective(700px) rotateX(90deg)', zIndex: 1, offset: 0.5 },
          { transform: 'perspective(700px) rotateX(180deg)', zIndex: -1 },
        ],
        { duration: ms * 0.75, delay: ms * 0.2 },
      );
      add(q('.art--note'), [{ transform: 'translateY(0)' }, { transform: 'translateY(-46%)' }], { duration: ms * 0.6, delay: ms * 0.4 });
      break;
    }
    case 'window': {
      add(q('.art--sash-l'), [{ transform: 'perspective(700px) rotateY(0deg)' }, { transform: 'perspective(700px) rotateY(-102deg)' }], { duration: ms * 0.95, delay: ms * 0.05 });
      add(q('.art--sash-r'), [{ transform: 'perspective(700px) rotateY(0deg)' }, { transform: 'perspective(700px) rotateY(102deg)' }], { duration: ms * 0.95, delay: ms * 0.05 });
      tile.classList.add('is-open'); // la escarcha del fondo se vuelve luz cálida
      break;
    }
    case 'tag': {
      add(q('.art--thread'), [{ transform: 'translateY(0) scale(1)', opacity: 0.95 }, { transform: 'translateY(-45%) scale(0.5)', opacity: 0 }], { duration: ms * 0.5 });
      add(q('.art--tag'), [{ transform: 'rotate(0deg)', opacity: 1 }, { transform: 'rotate(-9deg)', opacity: 1, offset: 0.3 }, { transform: 'perspective(700px) rotateX(78deg) translateY(10%)', opacity: 0 }], { duration: ms });
      add(q('.art--stamp'), [{ transform: 'rotate(0deg) scale(1)', opacity: 1 }, { transform: 'rotate(160deg) scale(0.4)', opacity: 0 }], { duration: ms * 0.7 });
      break;
    }
    case 'birthday': {
      // Los globos se van volando, los banderines suben y el pastel se queda con sus velitas encendidas.
      add(q('.art--balloons'), [{ transform: 'translateY(0) rotate(0deg)', opacity: 1 }, { transform: 'translateY(-260%) rotate(-8deg)', opacity: 0 }], { duration: ms * 1.4, easing: 'ease-in' });
      add(q('.art--flags'), [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-40%)', opacity: 0 }], { duration: ms * 0.7, delay: ms * 0.2 });
      add(q('.art--sub'), [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.5 });
      add(q('.art--cake'), [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }], { duration: ms, delay: ms * 0.2 });
      break;
    }
    case 'final': {
      add(q('.art--bow'), [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { transform: 'translateY(-90%) scale(1.25)', opacity: 0 }], { duration: ms * 0.55 });
      add(q('.art--knot'), [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.8)', opacity: 0 }], { duration: ms * 0.55 });
      add(q('.art--ribbon'), [{ transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(0)', opacity: 0 }], { duration: ms * 0.6, delay: ms * 0.2 });
      add(q('.art--band'), [{ transform: 'scaleY(1)', opacity: 1 }, { transform: 'scaleY(0)', opacity: 0 }], { duration: ms * 0.6, delay: ms * 0.3 });
      break;
    }
  }
}

/**
 * Dibuja el regalo, sobre, ventana, etiqueta o caja final dentro de `stage` y lo abre.
 * Resuelve cuando termina el paso 2 (o al pulsar "Saltar"); el escenario queda en su pose
 * abierta hasta que quien llama lo retire. Los corazones siguen cayendo después.
 */
export async function playOpeningSequence(stage: HTMLElement, variant: TileVariant, opts: OpeningOptions): Promise<void> {
  const { frame, tile, skip } = draw(stage, variant, opts);
  const big = isBig(variant, opts.isFinal);
  const t = timingFor(big);
  const running = new Set<Animation>();
  let skipped = false;

  const add: Adder = (el, frames, options) => {
    if (!el || typeof (el as HTMLElement).animate !== 'function') return;
    const animation = (el as HTMLElement).animate(frames, {
      easing: EASE,
      fill: 'forwards',
      ...options,
      duration: skipped ? 1 : Number(options.duration ?? 0),
      delay: skipped ? 0 : Number(options.delay ?? 0),
    });
    running.add(animation);
    if (skipped) animation.finish(); // tras "Saltar" todo llega de golpe a su pose final
  };

  /**
   * Espera a que acaben las animaciones en curso (o a que "Saltar" las termine). Un tope de
   * seguridad evita que la secuencia se quede colgada si el navegador congela la línea de tiempo.
   */
  const settle = async (): Promise<void> => {
    const batch = [...running];
    await untilDone(batch);
    for (const a of batch) running.delete(a);
  };

  const finishNow = (): void => {
    skipped = true;
    for (const a of running) {
      try {
        a.finish();
      } catch {
        /* animación ya terminada */
      }
    }
  };
  skip.addEventListener('click', finishNow);
  skip.focus({ preventScroll: true });

  try {
    if (opts.reducedMotion) {
      // Sin balanceo ni partículas: la cajita se funde y deja paso al contenido.
      add(frame, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'linear' });
      await settle();
      return;
    }

    // 1 · balanceo
    add(frame, [
      { transform: 'rotate(0deg) scale(1)' },
      { transform: 'rotate(-3.5deg) scale(1.02)', offset: 0.25 },
      { transform: 'rotate(3.5deg) scale(1.03)', offset: 0.55 },
      { transform: 'rotate(-1.8deg) scale(1.03)', offset: 0.8 },
      { transform: 'rotate(0deg) scale(1.04)' },
    ], { duration: t.sway, easing: 'ease-in-out' });
    await settle();
    if (!stage.isConnected) return;

    // 2 · se abre (el resplandor nace del interior)
    stage.classList.add('is-open');
    add(stage.querySelector('.opening__glow'), [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: t.open });
    add(stage.querySelector('.opening__rays'), [{ opacity: 0, transform: 'scale(0.5) rotate(0deg)' }, { opacity: 0.9, transform: 'scale(1) rotate(30deg)' }], { duration: t.open });
    openVariant(variant, tile, t.open, add);
    // "Hoy es su día…" aparece y se queda un momento antes de dar paso al pastel.
    add(
      stage.querySelector('.opening__note'),
      [
        { opacity: 0, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'translateY(0)', offset: 0.35 },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: t.open + BIRTHDAY_HOLD_MS, delay: t.open * 0.2 },
    );

    // 3 · corazones y destellos justo cuando la caja cede
    if (!skipped && opts.particles !== false) {
      const burst = (): void => {
        if (skipped || !stage.isConnected) return;
        void burstParticles(frame.getBoundingClientRect(), {
          count: big ? 40 : 16,
          kinds: ['heart', 'sparkle'],
          gold: big,
        });
      };
      burst();
      if (variant === 'birthday') confettiRain(70);
    }
    await settle();
  } finally {
    skip.removeEventListener('click', finishNow);
    skip.hidden = true;
  }
}

/** El escenario se desvanece para dejar el sitio al contenido. */
export async function leaveStage(stage: HTMLElement, isFinal: boolean): Promise<void> {
  if (typeof stage.animate !== 'function') return;
  const a = stage.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.06)' }], {
    duration: timingFor(isFinal).exit,
    easing: 'ease-out',
    fill: 'forwards',
  });
  await untilDone([a]);
}

/**
 * El contenido aparece: la primera vez sube desde abajo (400 ms; 600 en el final); al reabrir,
 * una transición de 250 ms de escala 0.98 a 1; con movimiento reducido, un fundido de 200 ms.
 */
export function enterContent(el: HTMLElement, mode: 'rise' | 'settle', opts: { reducedMotion: boolean; isFinal: boolean }): void {
  if (typeof el.animate !== 'function') return;
  if (opts.reducedMotion) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'linear' });
  } else if (mode === 'rise') {
    el.animate(
      [{ opacity: 0, transform: 'translateY(36px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: timingFor(opts.isFinal).reveal, easing: EASE },
    );
  } else {
    el.animate(
      [{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'scale(1)' }],
      { duration: 250, easing: EASE },
    );
  }
}

/**
 * Efectos decorativos. Todo es presentación: nodos `aria-hidden`, sin eventos,
 * animados solo con transform/opacity. Apagarlos (data-effects="off" o
 * prefers-reduced-motion) lo decide el CSS; aquí solo se crean y se retiran.
 */
import { icon } from './icons';
import { prefersReducedMotion } from './theme';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_SNOW = 18;
const rand = (min: number, max: number): number => min + Math.random() * (max - min);
const clamp = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

function decorative(el: HTMLElement, className: string): HTMLElement {
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/* ----------------------------------------------------------------- nieve -- */

/** Copos suaves que caen despacio (máximo 18). Devuelve la función que los retira. */
export function mountSnow(container: HTMLElement, count = 14): () => void {
  const total = clamp(Math.round(count), 0, MAX_SNOW);
  const layer = decorative(document.createElement('div'), 'snow');

  for (let i = 0; i < total; i++) {
    const flake = document.createElement('span');
    flake.className = i % 4 === 3 ? 'snow__flake snow__flake--gold' : 'snow__flake';
    flake.style.cssText = [
      `--x:${(((i + rand(0.1, 0.9)) / total) * 100).toFixed(1)}%`,
      `--s:${rand(4, 10).toFixed(1)}px`,
      `--o:${rand(0.5, 0.9).toFixed(2)}`,
      `--dur:${rand(12, 24).toFixed(1)}s`,
      `--delay:-${rand(0, 24).toFixed(1)}s`,
      `--drift:${rand(-48, 48).toFixed(0)}px`,
    ].join(';');
    layer.append(flake);
  }

  container.append(layer);
  return () => layer.remove();
}

/* ----------------------------------------------------------------- luces -- */

const SWAGS = 3; // tramos de cable entre grapas
const WIRE_H = 44; // alto del cable en px (coincide con el viewBox)
const SWAG_CONTROL_Y = 30; // el cable cae ~15 px en el centro de cada tramo

/**
 * Guirnalda de bombillas cálidas colgando de un cable con caída suave.
 * Entre 8 y 12 bombillas; cada una parpadea lento y desfasada (3 a 6 s).
 */
export function mountLights(container: HTMLElement, count = 10): () => void {
  const total = clamp(Math.round(count), 8, 12);
  const layer = decorative(document.createElement('div'), 'lights');

  // Cable: una curva cuadrática por tramo. Con el punto de control a mitad de
  // camino, x es lineal en t y y = 2·t·(1−t)·control: así colocamos las bombillas.
  const wire = document.createElementNS(SVG_NS, 'svg');
  wire.setAttribute('class', 'lights__wire');
  wire.setAttribute('viewBox', `0 0 100 ${WIRE_H}`);
  wire.setAttribute('preserveAspectRatio', 'none');
  wire.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  const seg = 100 / SWAGS;
  let d = 'M0 2';
  for (let s = 0; s < SWAGS; s++) {
    d += ` Q${(s * seg + seg / 2).toFixed(2)} ${SWAG_CONTROL_Y} ${((s + 1) * seg).toFixed(2)} 2`;
  }
  path.setAttribute('d', d);
  wire.append(path);
  layer.append(wire);

  for (let i = 0; i < total; i++) {
    const u = (i + 0.5) / total;
    const s = Math.min(SWAGS - 1, Math.floor(u * SWAGS));
    const t = u * SWAGS - s;
    const y = 2 + 2 * t * (1 - t) * (SWAG_CONTROL_Y - 2);

    const bulb = document.createElement('span');
    bulb.className = `lights__bulb lights__bulb--${i % 3}`;
    const twinkle = rand(3, 6);
    bulb.style.cssText = [
      `left:${(u * 100).toFixed(2)}%`,
      `top:${y.toFixed(1)}px`,
      `--on-delay:${(0.25 + i * 0.12).toFixed(2)}s`,
      `--twinkle:${twinkle.toFixed(2)}s`,
      `--twinkle-delay:-${rand(0, twinkle).toFixed(2)}s`,
    ].join(';');
    bulb.append(document.createElement('i'));
    layer.append(bulb);
  }

  container.append(layer);
  return () => layer.remove();
}

/* ------------------------------------------------------------ partículas -- */

type Kind = 'heart' | 'sparkle';
const HEART_COLORS = ['#C7435D', '#D9586F', '#E8B4B8'];
const GOLD_COLORS = ['#D4AF77', '#F3DDB0', '#E5C48C'];

export interface BurstOptions {
  count?: number;
  kinds?: Kind[];
  gold?: boolean;
}

/**
 * Lluvia breve de corazones y destellos que sale de `origin`.
 * Resuelve de inmediato (sin crear nodos) si los efectos están apagados.
 */
export async function burstParticles(
  origin: DOMRect | { x: number; y: number },
  opts: BurstOptions = {},
): Promise<void> {
  if (document.documentElement.dataset.effects === 'off' || prefersReducedMotion()) return;

  const count = clamp(Math.round(opts.count ?? 14), 1, 40);
  const kinds = opts.kinds?.length ? opts.kinds : (['heart', 'sparkle'] as Kind[]);
  const ox = 'width' in origin ? origin.x + origin.width / 2 : origin.x;
  const oy = 'height' in origin ? origin.y + origin.height / 2 : origin.y;

  const layer = decorative(document.createElement('div'), 'particles');
  layer.setAttribute('popover', 'manual'); // capa superior: se ve incluso sobre un <dialog> modal
  document.body.append(layer);
  try {
    (layer as HTMLElement & { showPopover?: () => void }).showPopover?.();
  } catch {
    /* sin Popover API: basta con el z-index */
  }

  try {
    const animations: Animation[] = [];
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length]!;
      const size = kind === 'heart' ? rand(15, 26) : rand(12, 20);
      const palette = opts.gold || kind === 'sparkle' ? GOLD_COLORS : HEART_COLORS;
      const el = document.createElement('span');
      el.className = 'particles__item';
      el.style.color = palette[Math.floor(Math.random() * palette.length)]!;
      el.append(icon(kind === 'heart' ? 'heartFilled' : 'sparkle', { size }));
      layer.append(el);

      if (typeof el.animate !== 'function') continue; // entornos sin Web Animations
      const angle = rand(-Math.PI * 0.95, -Math.PI * 0.05); // hacia arriba, abanico amplio
      const dist = rand(50, 150);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const fall = rand(30, 90);
      const spin = rand(-50, 50);
      const half = size / 2;
      const at = (x: number, y: number, scale: number, rot: number): string =>
        `translate3d(${(ox - half + x).toFixed(1)}px, ${(oy - half + y).toFixed(1)}px, 0) rotate(${rot.toFixed(0)}deg) scale(${scale})`;

      animations.push(
        el.animate(
          [
            { transform: at(0, 0, 0.3, 0), opacity: 0 },
            { transform: at(dx * 0.7, dy * 0.7, 1, spin * 0.5), opacity: 1, offset: 0.22 },
            { transform: at(dx * 0.92, dy * 0.92 + fall * 0.35, 0.95, spin * 0.8), opacity: 0.95, offset: 0.62 },
            { transform: at(dx, dy + fall, 0.8, spin), opacity: 0 },
          ],
          { duration: rand(900, 1500), delay: rand(0, 160), easing: 'cubic-bezier(.22,.8,.3,1)', fill: 'both' },
        ),
      );
    }

    await Promise.all(animations.map((a) => a.finished));
  } catch {
    /* animación cancelada o que lanzó: es decorativa, solo limpiamos */
  } finally {
    layer.remove();
  }
}

/* ---------------------------------------------------------------- confeti -- */

const CONFETTI_COLORS = ['#C7435D', '#D4AF77', '#782D45', '#F8E1E7', '#E8B4B8', '#F3DDB0'];
/** La caída más larga dura 3,8 s + 0,6 s de retraso. */
const CONFETTI_CLEANUP_MS = 4800;

/**
 * Lluvia de papelitos de colores sobre toda la pantalla (cumpleaños). Va en una capa `popover`
 * para verse incluso sobre el modal. Con los efectos apagados o menos movimiento no crea nada.
 * Devuelve la función que la retira antes de tiempo.
 */
export function confettiRain(count = 90): () => void {
  if (document.documentElement.dataset.effects === 'off' || prefersReducedMotion()) return () => {};
  const layer = decorative(document.createElement('div'), 'particles particles--confetti');
  layer.setAttribute('popover', 'manual');
  const n = clamp(Math.round(count), 1, 140);
  for (let i = 0; i < n; i++) {
    const piece = decorative(document.createElement('span'), 'cake-confetti');
    piece.style.cssText = [
      `--x:${rand(0, 100).toFixed(1)}vw`,
      `--w:${rand(6, 12).toFixed(1)}px`,
      `--h:${rand(9, 18).toFixed(1)}px`,
      `--c:${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}`,
      `--t:${rand(2.2, 3.8).toFixed(2)}s`,
      `--d:${rand(0, 0.6).toFixed(2)}s`,
      `--dx:${rand(-80, 80).toFixed(0)}px`,
      `--r:${rand(-450, 450).toFixed(0)}deg`,
    ].join(';');
    layer.append(piece);
  }
  document.body.append(layer);
  try {
    (layer as HTMLElement & { showPopover?: () => void }).showPopover?.();
  } catch {
    /* sin Popover API: basta con el z-index */
  }
  const timer = setTimeout(() => layer.remove(), CONFETTI_CLEANUP_MS);
  return () => {
    clearTimeout(timer);
    layer.remove();
  };
}

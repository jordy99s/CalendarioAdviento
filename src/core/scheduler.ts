import type { CalendarConfig } from '../content/types';
import { nextUnlockInstant } from './time';

export interface SchedulerOptions {
  now: () => Date;
  config: CalendarConfig;
  /** Una vez por segundo (y al volver a la pestaña). */
  onTick: (now: Date) => void;
  /** Cuando el próximo desbloqueo calculado en el tic anterior ya quedó atrás. */
  onUnlock: (now: Date) => void;
}

/**
 * Tic cada 1000 ms alineado al inicio del segundo. Los temporizadores se congelan con el
 * teléfono dormido, así que el estado se recalcula también al volver a primer plano
 * (`visibilitychange`, `focus`, `pageshow`). Devuelve la función que lo detiene.
 */
export function startScheduler(opts: SchedulerOptions): () => void {
  const { now, config, onTick, onUnlock } = opts;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let pendingUnlock = nextUnlockInstant(now(), config)?.getTime() ?? null;
  let lastSeen = now().getTime();

  function check(): void {
    const n = now();
    // Reloj que retrocede (simulador de desarrollo): se recalcula sin anunciar nada.
    if (n.getTime() < lastSeen) pendingUnlock = nextUnlockInstant(n, config)?.getTime() ?? null;
    lastSeen = n.getTime();
    if (pendingUnlock !== null && pendingUnlock <= n.getTime()) {
      pendingUnlock = nextUnlockInstant(n, config)?.getTime() ?? null;
      onUnlock(n);
    } else if (pendingUnlock === null) {
      pendingUnlock = nextUnlockInstant(n, config)?.getTime() ?? null;
    }
    onTick(n);
  }

  function schedule(): void {
    if (stopped) return;
    if (timer !== null) clearTimeout(timer);
    const into = now().getTime() % 1000;
    timer = setTimeout(tick, Math.max(1, 1000 - (into < 0 ? into + 1000 : into)));
  }

  function tick(): void {
    timer = null;
    if (stopped) return;
    check();
    schedule();
  }

  function wake(): void {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    check();
    schedule();
  }

  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', wake);
  schedule();

  return () => {
    stopped = true;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('focus', wake);
    window.removeEventListener('pageshow', wake);
  };
}

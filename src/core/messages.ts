import type { CalendarConfig } from '../content/types';

/** Elige un mensaje de forma determinista: `list[seed mod n]`. Lista vacía → ''. */
export function pickMessage(list: readonly string[], seed: number): string {
  const n = list.length;
  if (n === 0) return '';
  const s = Number.isFinite(seed) ? Math.floor(seed) : 0;
  return list[((s % n) + n) % n] ?? '';
}

/** Mensaje secundario de la cabecera: cambia de una visita a otra. */
export function secondaryMessageForVisit(config: CalendarConfig, visits: number): string {
  return pickMessage(config.messages.secondary, visits);
}

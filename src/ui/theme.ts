import type { CalendarConfig } from '../content/types';

/** Vuelca los colores de `calendar.json` en las variables CSS (--rose … --gold). */
export function applyTheme(config: CalendarConfig, root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(config.theme.colors)) {
    root.style.setProperty(`--${name}`, value);
  }
}

/** `data-effects="on|off"` en <html>: el CSS apaga nieve, partículas y el parpadeo de las luces. */
export function applyEffectsPreference(enabled: boolean): void {
  document.documentElement.dataset.effects = enabled ? 'on' : 'off';
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** Los efectos se muestran solo si ella los quiere y el sistema no pide menos movimiento. */
export function effectsEnabled(prefs: { effects: boolean }): boolean {
  return prefs.effects && !prefersReducedMotion();
}

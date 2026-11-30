/**
 * Música de fondo. Nunca suena sola: solo cuando ella pulsa el botón (aunque `prefs.music`
 * recuerde que la última vez la dejó encendida). Sube de 0 a 0.35 en 1.5 s y baja en 0.4 s.
 */
import { resolveMediaUrl } from '../content/loader';
import type { ProgressStore } from '../core/storage';
import { ui } from './strings';
import { showToast } from './toast';

const TARGET_VOLUME = 0.35;
const FADE_IN_MS = 1500;
const FADE_OUT_MS = 400;

export interface MusicController {
  readonly available: boolean;
  /** Enciende o apaga; devuelve el estado resultante (false si no se pudo reproducir). */
  toggle(): Promise<boolean>;
  isPlaying(): boolean;
  /** Detiene y suelta el audio (cierre de la app y pruebas). */
  destroy(): void;
}

export function createMusicController(
  src: string | null,
  store: ProgressStore,
  /** Se llama cuando la música se detiene por su cuenta (p. ej. al sonar un video o audio de una sorpresa). */
  onStop?: () => void,
): MusicController {
  if (!src) {
    return { available: false, toggle: async () => false, isPlaying: () => false, destroy() {} };
  }

  const audio = document.createElement('audio');
  audio.loop = true;
  audio.preload = 'none';
  audio.src = resolveMediaUrl(src);
  audio.volume = 0;

  let playing = false;
  /** `audio.play()` pendiente: un segundo toggle en ese lapso significa "detener". */
  let starting = false;
  let cancelStart = false;
  let fade: ReturnType<typeof setInterval> | null = null;

  /** Rampa lineal del volumen; con pocos ms (o sin temporizador útil) salta directo. */
  function ramp(to: number, ms: number, done?: () => void): void {
    if (fade !== null) clearInterval(fade);
    fade = null;
    const from = audio.volume;
    const start = Date.now();
    if (ms <= 0 || from === to) {
      audio.volume = to;
      done?.();
      return;
    }
    fade = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / ms);
      audio.volume = Math.min(1, Math.max(0, from + (to - from) * t));
      if (t >= 1) {
        if (fade !== null) clearInterval(fade);
        fade = null;
        done?.();
      }
    }, 50);
  }

  function stop(): void {
    playing = false;
    store.setPref('music', false);
    ramp(0, FADE_OUT_MS, () => {
      if (!playing) audio.pause();
    });
  }

  async function toggle(): Promise<boolean> {
    if (starting) {
      cancelStart = true;
      return false;
    }
    if (playing) {
      stop();
      return false;
    }
    starting = true;
    cancelStart = false;
    try {
      audio.volume = 0;
      await audio.play();
    } catch {
      starting = false;
      cancelStart = false;
      playing = false;
      showToast(ui.musicFailed);
      return false;
    }
    starting = false;
    if (cancelStart) {
      cancelStart = false;
      audio.pause();
      audio.volume = 0;
      return false;
    }
    playing = true;
    store.setPref('music', true);
    ramp(TARGET_VOLUME, FADE_IN_MS);
    return true;
  }

  // Si un video o audio de una sorpresa empieza a sonar, la música ambiente se pausa (y no se reanuda sola).
  const onMediaPlay = (e: Event): void => {
    const el = e.target;
    if (el === audio || !(el instanceof HTMLMediaElement)) return;
    if (starting) cancelStart = true;
    if (!playing) return;
    stop();
    onStop?.();
  };
  document.addEventListener('play', onMediaPlay, true);

  return {
    available: true,
    toggle,
    isPlaying: () => playing,
    destroy() {
      document.removeEventListener('play', onMediaPlay, true);
      if (fade !== null) clearInterval(fade);
      fade = null;
      playing = false;
      if (!audio.paused) audio.pause();
      audio.removeAttribute('src');
    },
  };
}

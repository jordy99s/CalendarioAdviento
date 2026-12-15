/**
 * Bloque "pastel" (cumpleaños): ella apaga las velitas tocándolas (o soplándole al micrófono) y,
 * al apagar la última, sale confeti y aparece lo que trae dentro (su carta, fotos…).
 * Que ya las apagó se guarda como las respuestas (`ctx.answers`, valor 'yes'), solo en su navegador.
 * Todo el texto del contenido entra por `h()` como texto; el único marcado que se parsea es el dibujo
 * constante de `cake-art.ts` (con <template>, igual que `ui/icons.ts`).
 */
import { DEFAULT_CAKE_ID, isAnswerId } from '../content/answer-id';
import { h } from '../ui/dom';
import { confettiRain } from '../ui/effects';
import { fail, registerBlock, renderBlocks } from './core';
import { CAKE, CAKE_TOP_Y, CAKE_VIEWBOX } from './cake-art';

const DEFAULT_TITLE = 'Cierre los ojitos, pida un deseo y apague sus velitas';
const DEFAULT_DONE_TITLE = '¡Feliz cumpleaños, mi amor!';
const DEFAULT_CANDLES = 5;
const HINT_TAP = 'Toque cada velita para apagarla.';
const HINT_BLOW = 'Toque cada velita para apagarla… o sóplele al teléfono.';
const HINT_NO_MIC = 'Sin micrófono no pasa nada: toque cada velita para apagarla.';
const BLOW_LABEL = '🎤 Soplar de verdad';
const AGAIN_LABEL = 'Encender las velitas otra vez';

/** Pausa entre la última velita y la fiesta, para que se vea el humito. */
const CELEBRATE_DELAY_MS = 450;
/** Un soplido es ruido fuerte y sostenido: umbral de volumen (RMS) y cuántos cuadros seguidos. */
const BLOW_RMS = 0.11;
const BLOW_FRAMES = 6;
/** Mientras sigue soplando, apaga una velita cada tanto (no todas de golpe). */
const BLOW_STEP_MS = 250;

/** Ancho, en unidades del viewBox, sobre el que se reparten las velitas (piso de arriba: 78–222). */
const SPREAD = { candles: 116, digits: 56 };

function art(): SVGElement {
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg viewBox="${CAKE_VIEWBOX}" aria-hidden="true" focusable="false">${CAKE}</svg>`;
  return tpl.content.firstElementChild as SVGElement;
}

function micAvailable(): boolean {
  return Boolean(globalThis.isSecureContext && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia);
}

registerBlock('cake', (block, ctx) => {
  const rawId = block.id;
  if (rawId !== undefined && rawId !== null && !isAnswerId(rawId)) fail('Identificador de pastel no válido');
  const id = rawId ?? DEFAULT_CAKE_ID;

  const age = block.age?.trim() ?? '';
  const digits = /^\d{1,3}$/.test(age) ? age.split('') : null;
  const count = digits ? digits.length : Math.min(9, Math.max(1, Number(block.candles) || DEFAULT_CANDLES));
  const titleBefore = block.title?.trim() || DEFAULT_TITLE;
  const titleAfter = block.doneTitle?.trim() || DEFAULT_DONE_TITLE;

  const title = h('h3', { class: 'cake__title', tabindex: '-1' }, titleBefore);
  const stage = h('div', { class: 'cake__art' }, art());
  const candles: HTMLButtonElement[] = [];
  const spread = digits ? SPREAD.digits : SPREAD.candles;
  for (let i = 0; i < count; i++) {
    const x = count === 1 ? 150 : 150 - spread / 2 + (spread * i) / (count - 1);
    const candle = h(
      'button',
      {
        type: 'button',
        class: digits ? 'candle candle--num' : 'candle',
        'aria-label': `Apagar la velita ${i + 1} de ${count}`,
        style: `--x:${((x / 300) * 100).toFixed(2)}%;--y:${((1 - CAKE_TOP_Y / 230) * 100).toFixed(2)}%`,
      },
      h('span', { class: 'candle__stick', 'aria-hidden': 'true' }, digits ? (digits[i] ?? '') : ''),
      h('span', { class: 'candle__wick' }),
      h('span', { class: 'candle__flame' }),
      h('span', { class: 'candle__smoke' }),
    );
    candle.addEventListener('click', () => blowOut(candle));
    candles.push(candle);
    stage.append(candle);
  }

  const meter = h('span', { class: 'cake__meter', 'aria-hidden': 'true' }, h('i'));
  const blow = h('button', { type: 'button', class: 'cake__blow', 'aria-pressed': 'false' }, BLOW_LABEL, meter);
  const hint = h('p', { class: 'cake__hint' }, HINT_BLOW);
  if (!micAvailable()) {
    blow.hidden = true;
    hint.textContent = HINT_TAP;
  }

  const again = h('button', { type: 'button', class: 'cake__again' }, AGAIN_LABEL);
  const reveal = h('div', { class: 'cake__reveal' });
  const after = h(
    'div',
    { class: 'cake__after', 'aria-live': 'polite' },
    h('div', {}, block.wish?.trim() ? h('p', { class: 'cake__wish' }, block.wish) : null, again, reveal),
  );
  after.inert = true;

  const el = h(
    'section',
    { class: 'block block--cake cake' },
    block.eyebrow?.trim() ? h('p', { class: 'hand cake__eyebrow' }, block.eyebrow) : null,
    title,
    stage,
    blow,
    hint,
    after,
  );

  let done = false;
  let celebrateTimer: ReturnType<typeof setTimeout> | undefined;

  function paintDone(): void {
    done = true;
    el.setAttribute('data-done', '');
    title.textContent = titleAfter;
    title.classList.add('foil-text');
    after.inert = false;
    for (const c of candles) {
      c.classList.add('is-out');
      c.disabled = true;
    }
    if (!reveal.firstChild && block.blocks && block.blocks.length > 0) reveal.append(renderBlocks(block.blocks, ctx));
  }

  function celebrate(): void {
    stopMic();
    ctx.answers?.set(id, 'yes');
    paintDone();
    confettiRain(110);
    // La última velita quedó inhabilitada y perdió el foco: pasa al título para no salir del modal.
    title.focus({ preventScroll: true });
  }

  function blowOut(candle: HTMLButtonElement): void {
    if (done || candle.classList.contains('is-out')) return;
    candle.classList.add('is-out');
    candle.disabled = true;
    if (candles.every((c) => c.classList.contains('is-out'))) {
      clearTimeout(celebrateTimer);
      celebrateTimer = setTimeout(celebrate, CELEBRATE_DELAY_MS);
    }
  }

  again.addEventListener('click', () => {
    clearTimeout(celebrateTimer);
    done = false;
    ctx.answers?.set(id, null);
    el.removeAttribute('data-done');
    title.textContent = titleBefore;
    title.classList.remove('foil-text');
    after.inert = true;
    for (const c of candles) {
      c.classList.remove('is-out');
      c.disabled = false;
    }
    candles[0]?.focus();
  });

  /* ---------------------------------------------------------------- micrófono -- */
  let stream: MediaStream | null = null;
  let audio: AudioContext | null = null;
  let frame = 0;

  function stopMic(): void {
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    void audio?.close().catch(() => undefined);
    audio = null;
    blow.setAttribute('aria-pressed', 'false');
    meter.style.setProperty('--lvl', '0');
  }

  async function startMic(): Promise<void> {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      blow.hidden = true;
      hint.textContent = HINT_NO_MIC;
      return;
    }
    if (done || !el.isConnected) return stopMic();
    blow.setAttribute('aria-pressed', 'true');
    audio = new AudioContext();
    void audio.resume().catch(() => undefined);
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    audio.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let loud = 0;
    let last = 0;
    const tick = (t: number): void => {
      // Si cerró la sorpresa o ya las apagó todas, se suelta el micrófono.
      if (!el.isConnected || done) return stopMic();
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += v * v;
      const rms = Math.sqrt(sum / samples.length);
      meter.style.setProperty('--lvl', Math.min(1, rms / 0.25).toFixed(2));
      loud = rms > BLOW_RMS ? loud + 1 : 0;
      if (loud > BLOW_FRAMES && t - last > BLOW_STEP_MS) {
        last = t;
        const next = candles.find((c) => !c.classList.contains('is-out'));
        if (next) blowOut(next);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  blow.addEventListener('click', () => {
    if (stream) stopMic();
    else void startMic();
  });

  if (ctx.answers?.get(id) === 'yes') paintDone(); // ya las había apagado: sin confeti
  return el;
});

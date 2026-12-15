/**
 * Piezas dibujadas de la casilla de cumpleaños (banderines, globos y pastel con tres velitas).
 * Son marcado constante del proyecto, así que se parsean con <template>, como `icons.ts`.
 * El tamaño y la posición los pone tiles.css; las llamitas solo se encienden en la casilla disponible.
 */
export type BirthdayPart = 'flags' | 'balloons' | 'cake';

const FLAG_COLORS = ['#c7435d', '#d4af77', '#782d45', '#fff5e9', '#c7435d', '#d4af77', '#782d45'];

const FLAGS = [
  '<path d="M0 3 Q50 11 100 3" stroke="#b8935a" stroke-width="0.8" fill="none"/>',
  ...FLAG_COLORS.map((c, i) => {
    const x = 7 + i * 14;
    const y = (3 + Math.sin(((i + 0.5) / FLAG_COLORS.length) * Math.PI) * 7.5).toFixed(2);
    return `<path d="M${x - 5} ${y} l10 0 l-5 10 z" fill="${c}" stroke="rgb(120 45 69 / .25)" stroke-width=".4" transform="translate(0 -1)"/>`;
  }),
].join('');

const BALLOON = (cx: number, cy: number, rx: number, ry: number, fill: string, shine: number, string: string): string => `
  <g class="bd-balloon">
    <path d="${string}" stroke="#b8935a" stroke-width=".8" fill="none"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"/>
    <path d="M${cx - 2.5} ${cy + ry - 0.5}h5l-2.5 3z" fill="${fill}"/>
    <ellipse cx="${cx - rx * 0.35}" cy="${cy - ry * 0.4}" rx="${rx * 0.25}" ry="${ry * 0.3}" fill="#fff" opacity="${shine}"/>
  </g>`;

const BALLOONS = [
  BALLOON(22, 34, 14, 17, '#c7435d', 0.35, 'M22 52 C 20 64 26 72 22 84'),
  BALLOON(46, 24, 15, 18, '#d4af77', 0.45, 'M46 44 C 44 58 50 70 44 86'),
  BALLOON(66, 40, 12, 15, '#782d45', 0.3, 'M66 56 C 64 68 70 76 64 88'),
].join('');

const CAKE = `
  <ellipse cx="50" cy="66" rx="46" ry="5" fill="#fff" opacity=".85"/>
  <rect x="12" y="38" width="76" height="26" rx="4" fill="#f3c6cf"/>
  <path d="M12 42c0-3 2-5 5-5h66c3 0 5 2 5 5v3c-4 0-4 6-8 6s-4-5-8-5-4 7-8 7-4-6-8-6-4 5-8 5-4-7-8-7-4 6-8 6-4-5-8-5-4 6-8 6v-10z" fill="#fff5e9"/>
  <rect x="24" y="20" width="52" height="20" rx="3" fill="#e8a4b1"/>
  <path d="M24 23c0-2 1.5-3.5 3.5-3.5h45c2 0 3.5 1.5 3.5 3.5v2c-3 0-3 5-6 5s-3-4-6-4-3 5-6 5-3-4-6-4-3 4-6 4-3-5-6-5-3 4-6 4-3-4-6-4v-2z" fill="#fff5e9"/>
  <g fill="#d4af77"><circle cx="20" cy="56" r="1.4"/><circle cx="34" cy="58" r="1.4"/><circle cx="50" cy="56" r="1.4"/><circle cx="66" cy="58" r="1.4"/><circle cx="80" cy="56" r="1.4"/></g>
  ${[36, 50, 64]
    .map(
      (x) => `
    <rect x="${x - 2}" y="7" width="4" height="13" rx="1" fill="#fff8ee" stroke="#c7435d" stroke-width=".8"/>
    <path class="bd-flame" d="M${x} -3c2.6 3.2 3.4 5.4 3.4 7.2a3.4 3.4 0 0 1-6.8 0c0-1.8.8-4 3.4-7.2z" fill="#ffb43b"/>`,
    )
    .join('')}`;

const PARTS: Record<BirthdayPart, { viewBox: string; markup: string }> = {
  flags: { viewBox: '0 0 100 22', markup: FLAGS },
  balloons: { viewBox: '0 0 86 92', markup: BALLOONS },
  cake: { viewBox: '0 -6 100 74', markup: CAKE },
};

export function birthdayArt(part: BirthdayPart): SVGElement {
  const { viewBox, markup } = PARTS[part];
  const tpl = document.createElement('template');
  tpl.innerHTML = `<svg viewBox="${viewBox}" aria-hidden="true" focusable="false">${markup}</svg>`;
  return tpl.content.firstElementChild as SVGElement;
}

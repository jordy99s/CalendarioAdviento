/**
 * Dibujo constante del pastel del bloque `cake` (dos pisos, glaseado, plato). Es marcado propio
 * del proyecto, así que se puede parsear con <template>; las velitas no van aquí: son botones HTML.
 */
export const CAKE_VIEWBOX = '0 0 300 230';

/** Altura (en unidades del viewBox) de la superficie del piso de arriba, donde se apoyan las velitas. */
export const CAKE_TOP_Y = 84;

export const CAKE = `
  <defs>
    <linearGradient id="cake-t1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f6cdd5"/><stop offset="1" stop-color="#e8a4b1"/></linearGradient>
    <linearGradient id="cake-t2" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fbe3e8"/><stop offset="1" stop-color="#f0bcc7"/></linearGradient>
    <linearGradient id="cake-plate" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e9dccb"/></linearGradient>
  </defs>
  <ellipse cx="150" cy="214" rx="138" ry="13" fill="url(#cake-plate)" stroke="#d4af77" stroke-width="1.5"/>
  <rect x="38" y="140" width="224" height="70" rx="10" fill="url(#cake-t1)"/>
  <path d="M38 150c0-6 4-11 10-11h204c6 0 10 5 10 11v6c-9 0-9 14-18 14s-9-11-18-11-9 16-18 16-9-13-18-13-9 10-18 10-9-15-18-15-9 13-18 13-9-10-18-10-9 15-18 15-9-12-18-12-9 9-18 9v-11z" fill="#fff5e9"/>
  <path d="M38 196h224" stroke="#d4af77" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round"/>
  <rect x="78" y="80" width="144" height="64" rx="8" fill="url(#cake-t2)"/>
  <path d="M78 88c0-5 3.5-8.5 8.5-8.5h127c5 0 8.5 3.5 8.5 8.5v5c-8 0-8 12-16 12s-8-10-16-10-8 14-16 14-8-12-16-12-8 9-16 9-8-13-16-13-8 11-16 11-8-9-16-9-8 7-16 7v-4z" fill="#fff5e9"/>
  <g fill="#c7435d"><circle cx="96" cy="126" r="2.6"/><circle cx="150" cy="130" r="2.6"/><circle cx="204" cy="126" r="2.6"/></g>
  <g fill="#d4af77"><circle cx="123" cy="122" r="2.2"/><circle cx="177" cy="122" r="2.2"/></g>
  <g>
    <rect x="60" y="178" width="7" height="3" rx="1.5" fill="#782d45" transform="rotate(25 63 179)"/>
    <rect x="110" y="188" width="7" height="3" rx="1.5" fill="#d4af77" transform="rotate(-30 113 189)"/>
    <rect x="170" y="182" width="7" height="3" rx="1.5" fill="#c7435d" transform="rotate(40 173 183)"/>
    <rect x="226" y="186" width="7" height="3" rx="1.5" fill="#782d45" transform="rotate(-20 229 187)"/>
    <rect x="140" y="174" width="7" height="3" rx="1.5" fill="#fff" transform="rotate(10 143 175)"/>
  </g>`;

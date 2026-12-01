/**
 * Ilustraciones del bloque "pregunta": constantes propias del proyecto (nunca texto de ella ni de nadie),
 * por eso es seguro parsearlas con <template> igual que los iconos de `ui/icons.ts`.
 */
export const TREE = `
  <path d="M24 4 34 17h-5l8 10h-5l8 11H12l8-11h-5l8-10h-5z" fill="#2f6b4f"/>
  <path d="M24 4 34 17h-5l8 10h-5l8 11H24z" fill="#255a41"/>
  <rect x="21" y="38" width="6" height="6" rx="1" fill="#8a5a3c"/>
  <path d="m24 1 1.3 2.6 2.9.4-2.1 2 .5 2.9L24 7.6l-2.6 1.3.5-2.9-2.1-2 2.9-.4z" fill="#d4af77"/>
  <circle cx="19" cy="22" r="2" fill="#c7435d"/><circle cx="29" cy="30" r="2" fill="#d4af77"/>
  <circle cx="26" cy="19" r="1.6" fill="#f3ddb0"/><circle cx="18" cy="33" r="1.8" fill="#f3ddb0"/>
  <circle cx="31" cy="35" r="1.6" fill="#c7435d"/>`;

export const FLAKE = `
  <g stroke="#7fa7c4" stroke-width="2.4" stroke-linecap="round" fill="none">
    <path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19"/>
    <path d="m19 9 5 5 5-5M19 39l5-5 5 5M8.5 21l6.8-1.8L13.5 12.4M39.5 27l-6.8 1.8 1.8 6.8M8.5 27l6.8 1.8-1.8 6.8M39.5 21l-6.8-1.8 1.8-6.8"/>
  </g>`;

/** Ramita de pino con tres bolitas (se dibuja sobre la tarjeta). */
export const SPRIG = `
  <g fill="none" stroke="#2f6b4f" stroke-width="2.2" stroke-linecap="round">
    <path d="M8 6c40 10 70 14 87 14s47-4 87-14"/>
    ${Array.from({ length: 14 }, (_, i) => {
      const x = 16 + i * 12;
      const y = (6 + Math.sin((i / 13) * Math.PI) * 13).toFixed(2);
      return `<path d="M${x} ${y}l-5 9M${x} ${y}l5 9" stroke="${i % 2 ? '#2f6b4f' : '#3d805f'}"/>`;
    }).join('')}
  </g>
  <circle cx="62" cy="30" r="7" fill="#c7435d"/><circle cx="60" cy="28" r="2" fill="#fff8"/>
  <circle cx="95" cy="34" r="8.5" fill="#d4af77"/><circle cx="92.5" cy="31.5" r="2.4" fill="#fff9"/>
  <circle cx="128" cy="30" r="7" fill="#782d45"/><circle cx="126" cy="28" r="2" fill="#fff6"/>
  <path d="M62 17v6M95 20v6M128 17v6" stroke="#b8935a" stroke-width="1.5"/>`;

export const CHECK =
  '<path d="M14 25l7 7 13-15" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>';

export const HEART =
  '<path d="M12 21s-7.5-4.6-9.6-9.2C.7 8 3 4 6.9 4c2.2 0 3.9 1.2 5.1 3 1.2-1.8 2.9-3 5.1-3C21 4 23.3 8 21.6 11.8 19.5 16.4 12 21 12 21z" fill="currentColor"/>';

/** Tamaños de lienzo (viewBox) de cada ilustración. */
export const VIEWBOX = { icon: '0 0 48 48', sprig: '0 0 190 54', heart: '0 0 24 24' } as const;

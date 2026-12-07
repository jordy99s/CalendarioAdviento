/** Clave de respuesta de un bloque `question` (también la usa el almacenamiento del progreso). */
export const ANSWER_ID = /^[a-z0-9-]{1,40}$/;
export const DEFAULT_ANSWER_ID = 'pregunta';
/** Los cupones guardan su canje junto a las respuestas. */
export const DEFAULT_COUPON_ID = 'cupon';

export function isAnswerId(v: unknown): v is string {
  return typeof v === 'string' && ANSWER_ID.test(v);
}

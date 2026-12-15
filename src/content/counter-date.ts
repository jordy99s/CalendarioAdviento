/** Fecha de un bloque contador: "AAAA-MM-DD" o "AAAA-MM-DD HH:MM" (hora del calendario). */
export interface CounterDate { year: number; month: number; day: number; hour: number; minute: number }

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/;

/** Devuelve la fecha si está bien escrita y existe en el calendario (nada de 30 de febrero); si no, null. */
export function parseCounterDate(value: unknown): CounterDate | null {
  if (typeof value !== 'string') return null;
  const m = FORMAT.exec(value.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0'].map(Number) as [number, number, number, number, number];
  if (month < 1 || month > 12 || hour > 23 || minute > 59) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day < 1 || day > daysInMonth) return null;
  return { year, month, day, hour, minute };
}

import { describe, expect, it } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import { countdownParts, formatRemainingLong, formatRemainingShort } from '../../src/ui/countdown';

const config = baseConfig();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('formatRemainingShort (toast de casilla bloqueada)', () => {
  it('días y horas', () => expect(formatRemainingShort(2 * DAY + 4 * HOUR + 30 * MIN)).toBe('2 d 4 h'));
  it('horas y minutos cuando falta menos de un día', () =>
    expect(formatRemainingShort(5 * HOUR + 12 * MIN)).toBe('5 h 12 min'));
  it('omite las partes en cero', () => {
    expect(formatRemainingShort(18 * HOUR)).toBe('18 h');
    expect(formatRemainingShort(2 * DAY)).toBe('2 d');
  });
  it('solo minutos cuando falta menos de una hora', () => expect(formatRemainingShort(42 * MIN + 5000)).toBe('42 min'));
  it('nunca menos de 1 min', () => expect(formatRemainingShort(8000)).toBe('1 min'));
});

describe('formatRemainingLong (aria-label)', () => {
  it('singular y plural', () => {
    expect(formatRemainingLong(DAY + HOUR)).toBe('1 día');
    expect(formatRemainingLong(2 * DAY + HOUR)).toBe('2 días');
    expect(formatRemainingLong(HOUR + 20 * MIN)).toBe('1 hora');
    expect(formatRemainingLong(3 * HOUR)).toBe('3 horas');
    expect(formatRemainingLong(30 * MIN)).toBe('30 minutos');
    expect(formatRemainingLong(10_000)).toBe('1 minuto');
  });
});

describe('countdownParts', () => {
  it('antes del inicio: "Faltan D días HH:MM:SS para que comience nuestro diciembre"', () => {
    // 30 nov 23:00 en Managua (UTC−6): falta 1 h para el 1 de diciembre
    const p = countdownParts(new Date('2026-12-01T05:00:00Z'), config);
    expect(p.phase).toBe('before');
    expect(p.pre + p.time + p.post).toBe('Faltan 01:00:00 para que comience nuestro diciembre');
    expect(p.note).toBe(config.messages.beforeStart);
  });

  it('antes del inicio con días, en singular y plural', () => {
    expect(countdownParts(new Date('2026-11-30T05:00:00Z'), config).time).toBe('1 día 01:00:00');
    expect(countdownParts(new Date('2026-11-28T06:00:00Z'), config).time).toBe('3 días 00:00:00');
  });

  it('durante diciembre: "Próxima sorpresa en HH:MM:SS"', () => {
    const p = countdownParts(new Date('2026-12-03T10:00:00Z'), config); // faltan 20 h para el día 4
    expect(p.phase).toBe('active');
    expect(p.pre + p.time + p.post).toBe('Próxima sorpresa en 20:00:00');
    expect(p.note).toBe('');
  });

  it('con un día entero por delante lleva el prefijo "N d"', () => {
    expect(countdownParts(new Date('2026-12-03T06:00:00Z'), config).time).toBe('1 d 00:00:00');
  });

  it('el último día no hay próxima sorpresa: no se muestra cuenta atrás', () => {
    const p = countdownParts(new Date('2026-12-24T12:00:00Z'), config);
    expect(p.phase).toBe('active');
    expect(p.time).toBe('');
  });

  it('después del final: solo el mensaje de cierre', () => {
    const p = countdownParts(new Date('2026-12-26T00:00:00Z'), config);
    expect(p.phase).toBe('after');
    expect(p.time).toBe('');
    expect(p.note).toBe(config.messages.afterEnd);
  });
});

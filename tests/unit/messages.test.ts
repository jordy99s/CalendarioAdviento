import { describe, expect, it } from 'vitest';
import { baseConfig } from '../helpers/content-fixture';
import { pickMessage, secondaryMessageForVisit } from '../../src/core/messages';

describe('pickMessage', () => {
  it('es determinista: list[seed mod n]', () => {
    expect(pickMessage(['a', 'b', 'c'], 4)).toBe('b');
    expect(pickMessage(['a', 'b', 'c'], 0)).toBe('a');
    expect(pickMessage(['a', 'b', 'c'], 3)).toBe('a');
    expect(pickMessage(['a', 'b', 'c'], 4)).toBe(pickMessage(['a', 'b', 'c'], 4));
  });

  it('lista vacía → cadena vacía', () => {
    expect(pickMessage([], 7)).toBe('');
  });

  it('tolera semillas negativas o con decimales', () => {
    expect(pickMessage(['a', 'b', 'c'], -1)).toBe('c');
    expect(pickMessage(['a', 'b', 'c'], 1.9)).toBe('b');
    expect(pickMessage(['a', 'b'], Number.NaN)).toBe('a');
  });
});

describe('secondaryMessageForVisit', () => {
  it('rota por los mensajes secundarios según la visita', () => {
    const cfg = baseConfig();
    const list = cfg.messages.secondary;
    expect(secondaryMessageForVisit(cfg, 0)).toBe(list[0]);
    expect(secondaryMessageForVisit(cfg, 1)).toBe(list[1 % list.length]);
    expect(secondaryMessageForVisit(cfg, list.length)).toBe(list[0]);
  });

  it('sin mensajes secundarios devuelve cadena vacía', () => {
    const cfg = baseConfig();
    cfg.messages.secondary = [];
    expect(secondaryMessageForVisit(cfg, 3)).toBe('');
  });
});

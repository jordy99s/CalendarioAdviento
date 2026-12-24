import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { blockSchemas } from '../../src/content/block-schema';
import { findPlaceholders, validateCalendar, validateDay } from '../../src/content/validate';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const calendar = (): any => JSON.parse(readFileSync('tests/fixtures/content/calendar.json', 'utf8'));

// spec §11 example, media paths adapted to content/media
const example = () => ({
  day: 1,
  published: true,
  title: 'El comienzo de algo bonito',
  subtitle: 'Una pequeña carta para ti',
  cover: 'media/day-01/cover.jpg',
  preview: 'Hoy comienza nuestro pequeño diciembre.',
  blocks: [
    { type: 'text', content: 'Quiero comenzar este mes recordándote lo feliz que me hace tenerte en mi vida.' },
    { type: 'image', src: 'media/day-01/photo.jpg', caption: 'Uno de mis recuerdos favoritos contigo.' },
    { type: 'youtube', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
  ] as unknown[],
  signature: 'Con todo mi amor.',
});

describe('validateDay', () => {
  it('accepts the spec example', () => {
    const r = validateDay(example());
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.title).toBe('El comienzo de algo bonito');
  });
  it('rejects day out of range', () => {
    expect(validateDay({ ...example(), day: 26 }).ok).toBe(false);
    expect(validateDay({ ...example(), day: 0 }).ok).toBe(false);
    expect(validateDay({ ...example(), day: 1.5 }).ok).toBe(false);
    expect(validateDay({ ...example(), day: 25 }).ok).toBe(true);
    expect(validateDay({ ...example(), day: 25 }, { maxDay: 24 }).ok).toBe(false);
  });
  it('checks expectedDay', () => {
    const r = validateDay(example(), { expectedDay: 2 });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('day');
  });
  it('rejects non-objects', () => {
    expect(validateDay(null).ok).toBe(false);
    expect(validateDay('x').ok).toBe(false);
    expect(validateDay([]).ok).toBe(false);
  });
  it('requires a title', () => {
    const r = validateDay({ ...example(), title: '  ' });
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('title');
  });
  it('allows empty blocks only when unpublished', () => {
    expect(validateDay({ ...example(), blocks: [] }).ok).toBe(false);
    expect(validateDay({ ...example(), published: false, blocks: [] }).ok).toBe(true);
    expect(validateDay({ ...example(), blocks: 'x' }).ok).toBe(false);
  });
  it('reports invalid youtube urls with the path', () => {
    const ex = example();
    ex.blocks[2] = { type: 'youtube', url: 'https://vimeo.com/1' };
    const r = validateDay(ex);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('blocks[2].url'))).toBe(true);
    expect(r.errors.join('\n')).toContain('no es una URL de YouTube válida');
  });
  it('reports unknown block types', () => {
    const ex = example();
    ex.blocks.push({ type: 'x' });
    const r = validateDay(ex);
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('blocks[3].type: tipo de bloque desconocido "x"');
  });
  it('rejects unsafe media paths in src, cover and poster', () => {
    expect(validateDay({ ...example(), cover: '../x.jpg' }).ok).toBe(false);
    const ex = example();
    ex.blocks[1] = { type: 'image', src: 'http://a.com/x.jpg' };
    const r = validateDay(ex);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.startsWith('blocks[1].src'))).toBe(true);
    const v = { ...example(), blocks: [{ type: 'video', src: 'media/day-01/v.mp4', poster: '/etc/passwd' }] };
    expect(validateDay(v).errors.some((e) => e.startsWith('blocks[0].poster'))).toBe(true);
  });
  it('validates link urls', () => {
    const bad = { ...example(), blocks: [{ type: 'link', url: 'javascript:alert(1)', label: 'x' }] };
    expect(validateDay(bad).errors.some((e) => e.startsWith('blocks[0].url'))).toBe(true);
    const good = { ...example(), blocks: [{ type: 'link', url: 'https://a.com', label: 'x' }] };
    expect(validateDay(good).ok).toBe(true);
  });
  it('validates galleries', () => {
    const good = { ...example(), blocks: [{ type: 'gallery', images: [{ src: 'media/day-01/a.jpg' }, { src: 'media/day-01/b.jpg', alt: 'b' }] }] };
    expect(validateDay(good).ok).toBe(true);
    const bad = { ...example(), blocks: [{ type: 'gallery', images: [{ src: 'media/day-01/a.jpg' }, { src: '../b.jpg' }] }] };
    expect(validateDay(bad).errors.some((e) => e.startsWith('blocks[0].images[1].src'))).toBe(true);
    expect(validateDay({ ...example(), blocks: [{ type: 'gallery', images: [] }] }).ok).toBe(false);
  });
  it('validates letters and forbids nested letters', () => {
    const good = {
      ...example(),
      blocks: [{ type: 'letter', greeting: 'Mi amor', content: 'hola', signature: 'yo', blocks: [{ type: 'image', src: 'media/day-01/a.jpg' }] }],
    };
    expect(validateDay(good).ok).toBe(true);
    const nested = { ...example(), blocks: [{ type: 'letter', content: 'x', blocks: [{ type: 'letter', content: 'y' }] }] };
    const r = validateDay(nested);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.startsWith('blocks[0].blocks[0]'))).toBe(true);
    const inner = { ...example(), blocks: [{ type: 'letter', content: 'x', blocks: [{ type: 'youtube', url: 'nope' }] }] };
    expect(validateDay(inner).errors.some((e) => e.startsWith('blocks[0].blocks[0].url'))).toBe(true);
  });
  it('validates text, quote and audio fields', () => {
    expect(validateDay({ ...example(), blocks: [{ type: 'text', content: '' }] }).ok).toBe(false);
    expect(validateDay({ ...example(), blocks: [{ type: 'text', content: 'x', style: 'weird' }] }).ok).toBe(false);
    expect(validateDay({ ...example(), blocks: [{ type: 'text', content: 'x', style: 'dedication' }] }).ok).toBe(true);
    expect(validateDay({ ...example(), blocks: [{ type: 'quote', text: 'q', author: 'a' }] }).ok).toBe(true);
    expect(validateDay({ ...example(), blocks: [{ type: 'quote' }] }).ok).toBe(false);
    expect(validateDay({ ...example(), blocks: [{ type: 'audio', src: 'media/day-01/a.mp3' }] }).ok).toBe(true);
    expect(validateDay({ ...example(), blocks: [{ type: 'audio' }] }).ok).toBe(false);
  });
});

describe('bloque question', () => {
  const day = (blocks: unknown[]) => validateDay({ ...example(), blocks });
  it('acepta solo la pregunta y todos los campos opcionales', () => {
    expect(day([{ type: 'question', question: '¿Quieres pasar la Navidad conmigo?' }]).ok).toBe(true);
    expect(
      day([
        {
          type: 'question', question: '¿Sí?', eyebrow: 'Una pregunta…', yesLabel: '¡Claro!', noLabel: 'Aún no',
          yesReply: 'Qué bien', noReply: 'Está bien', id: 'navidad-2026',
        },
      ]).ok,
    ).toBe(true);
  });
  it('exige la pregunta y que sea texto', () => {
    expect(day([{ type: 'question' }]).errors.join('\n')).toContain('blocks[0].question');
    expect(day([{ type: 'question', question: '   ' }]).ok).toBe(false);
    expect(day([{ type: 'question', question: 3 }]).ok).toBe(false);
  });
  it('los campos opcionales deben ser texto', () => {
    for (const key of ['eyebrow', 'yesLabel', 'noLabel', 'yesReply', 'noReply']) {
      expect(day([{ type: 'question', question: '¿?', [key]: 5 }]).errors.join('\n')).toContain(`blocks[0].${key}`);
    }
  });
  it('el id solo admite a-z, 0-9 y guion (1 a 40)', () => {
    for (const bad of ['Hola', 'con espacio', 'ñu', '', 'a'.repeat(41), 'a_b', 7]) {
      expect(day([{ type: 'question', question: '¿?', id: bad }]).errors.join('\n')).toContain('blocks[0].id');
    }
    expect(day([{ type: 'question', question: '¿?', id: 'a'.repeat(40) }]).ok).toBe(true);
  });
  it('se admite dentro de una carta, y el error lleva la ruta anidada', () => {
    expect(day([{ type: 'letter', content: 'Hola', blocks: [{ type: 'question', question: '¿?' }] }]).ok).toBe(true);
    const r = day([{ type: 'letter', content: 'Hola', blocks: [{ type: 'question' }] }]);
    expect(r.errors.join('\n')).toContain('blocks[0].blocks[0].question');
  });
  it('dos preguntas con el mismo id efectivo en un día son un error (por defecto "pregunta")', () => {
    const r = day([
      { type: 'question', question: 'A' },
      { type: 'text', content: 'x' },
      { type: 'question', question: 'B', id: 'pregunta' },
    ]);
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('blocks[2]');
    expect(r.errors.join('\n')).toContain('pregunta');
  });
  it('detecta el id repetido entre el nivel superior y una carta', () => {
    const r = day([
      { type: 'question', question: 'A', id: 'sii' },
      { type: 'letter', content: 'x', blocks: [{ type: 'question', question: 'B', id: 'sii' }] },
    ]);
    expect(r.ok).toBe(false);
    expect(r.errors.join('\n')).toContain('blocks[1].blocks[0]');
  });
  it('ids distintos conviven en el mismo día', () => {
    expect(
      day([
        { type: 'question', question: 'A' },
        { type: 'question', question: 'B', id: 'segunda' },
        { type: 'letter', content: 'x', blocks: [{ type: 'question', question: 'C', id: 'tercera' }] },
      ]).ok,
    ).toBe(true);
  });
  it('un id inválido no provoca además un aviso de duplicado', () => {
    const r = day([
      { type: 'question', question: 'A', id: 'MAL' },
      { type: 'question', question: 'B', id: 'MAL' },
    ]);
    expect(r.errors.every((e) => !e.includes('mismo id'))).toBe(true);
  });
  it('create() devuelve los valores por defecto del editor', () => {
    expect(blockSchemas.question.create()).toEqual({
      type: 'question', question: '', eyebrow: 'Una pregunta para ti…', yesLabel: '¡Sí!', noLabel: 'No', yesReply: '', noReply: '',
    });
  });
});

describe('blockSchemas', () => {
  it('has a schema per block type with Spanish labels', () => {
    expect(Object.keys(blockSchemas).sort()).toEqual(['audio', 'cake', 'counter', 'coupon', 'flipcards', 'gallery', 'image', 'letter', 'link', 'question', 'quiz', 'quote', 'recall', 'text', 'video', 'youtube']);
    const labels = Object.values(blockSchemas).map((s) => s.label);
    expect(labels).toEqual(expect.arrayContaining(['Texto', 'Imagen', 'Galería', 'Video de YouTube', 'Video', 'Audio', 'Carta de amor', 'Cita', 'Enlace', 'Pregunta']));
  });
  it('create() yields a block of its own type', () => {
    for (const [type, schema] of Object.entries(blockSchemas)) {
      expect(schema.type).toBe(type);
      expect(schema.create().type).toBe(type);
    }
  });
});

describe('validateCalendar', () => {
  it('accepts content/calendar.json', () => {
    const r = validateCalendar(JSON.parse(readFileSync('content/calendar.json', 'utf8')));
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it('rejects non-objects', () => {
    expect(validateCalendar(null).ok).toBe(false);
  });
  it('birthdayDay: optional day of the calendar, never the final one', () => {
    const c = calendar();
    c.birthdayDay = 21;
    expect(validateCalendar(c).ok).toBe(true);
    for (const bad of [0, 26, 24, 2.5, '21'] as unknown[]) {
      (c as { birthdayDay?: unknown }).birthdayDay = bad;
      const r = validateCalendar(c);
      expect(r.ok, String(bad)).toBe(false);
      expect(r.errors.some((e) => e.startsWith('birthdayDay'))).toBe(true);
    }
    c.enableDay25 = true;
    c.order = 'chronological';
    c.birthdayDay = 24;
    expect(validateCalendar(c).ok).toBe(true);
  });
  it('rejects an order with a repeated day', () => {
    const c = calendar();
    c.order = Array.from({ length: 24 }, (_, i) => i + 1);
    c.order[23] = 1;
    const r = validateCalendar(c);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.startsWith('order'))).toBe(true);
  });
  it('accepts a permutation order', () => {
    const c = calendar();
    c.order = Array.from({ length: 24 }, (_, i) => 24 - i);
    expect(validateCalendar(c).ok).toBe(true);
  });
  it('rejects an order with the wrong length or unknown days', () => {
    const c = calendar();
    c.order = [1, 2, 3];
    expect(validateCalendar(c).ok).toBe(false);
    c.order = 'random';
    expect(validateCalendar(c).ok).toBe(false);
  });
  it('rejects an invalid timezone', () => {
    const c = calendar();
    c.timezone = 'Mars/Base';
    const r = validateCalendar(c);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.startsWith('timezone'))).toBe(true);
  });
  it('rejects bad unlockTime, day range and colors', () => {
    let c = calendar();
    c.unlockTime = '24:00';
    expect(validateCalendar(c).ok).toBe(false);
    c = calendar();
    c.startDay = 10;
    c.endDay = 5;
    expect(validateCalendar(c).ok).toBe(false);
    c = calendar();
    c.endDay = 25;
    expect(validateCalendar(c).ok).toBe(false);
    c = calendar();
    c.theme.colors.gold = 'gold';
    const r = validateCalendar(c);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.startsWith('theme.colors.gold'))).toBe(true);
  });
  it('rejects bad music and missing sections', () => {
    let c = calendar();
    c.music = { src: 'http://x.com/a.mp3', title: '' };
    expect(validateCalendar(c).ok).toBe(false);
    c = calendar();
    c.music = { src: 'media/music/a.mp3', title: 'Canción' };
    expect(validateCalendar(c).ok).toBe(true);
    c = calendar();
    delete c.messages;
    expect(validateCalendar(c).ok).toBe(false);
  });
  it('includes day 25 in a permutation when enableDay25', () => {
    const c = calendar();
    c.enableDay25 = true;
    expect(validateCalendar({ ...c, order: Array.from({ length: 25 }, (_, i) => i + 1) }).ok).toBe(true);
  });
});

describe('findPlaceholders', () => {
  it('finds bracketed strings with dotted paths', () => {
    const found = findPlaceholders(calendar());
    expect(found).toContain('signature');
    expect(found).toContain('messages.allOpened.message');
  });
  it('indexes arrays and ignores markdown links', () => {
    const found = findPlaceholders({ a: ['ok', '[x]'], b: 'ver [aquí](https://a.com)', c: 5 });
    expect(found).toEqual(['a[1]']);
  });
  it('returns nothing for clean values', () => {
    expect(findPlaceholders({ a: 'hola', b: [1, null] })).toEqual([]);
  });
});

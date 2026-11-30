import { describe, expect, it, vi } from 'vitest';
import { createProgressStore, storageKey, type ProgressData } from '../../src/core/storage';

/** Minimal in-memory Storage fake. */
class FakeStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value));
  }
}

const securityError = () => new DOMException('blocked', 'SecurityError');
const quotaError = () => new DOMException('full', 'QuotaExceededError');

const ID = 'nuestro-diciembre-2026';
const d1 = new Date('2026-12-03T06:00:00.000Z');
const d2 = new Date('2026-12-09T18:30:00.000Z');

describe('storageKey', () => {
  it('uses the versioned namespace', () => {
    expect(storageKey('abc')).toBe('nuestro-diciembre:abc:v1');
  });
});

describe('createProgressStore: defaults and persistence', () => {
  it('returns defaults when there is no data', () => {
    const store = createProgressStore(ID, new FakeStorage());
    expect(store.persistent).toBe(true);
    expect(store.get()).toEqual({
      version: 1,
      opened: {},
      introSeen: false,
      celebrated: false,
      prefs: { music: false, effects: true },
      visits: 0,
    });
    expect(store.openedDays().size).toBe(0);
    expect(store.openedAt(3)).toBeNull();
  });

  it('keeps the first date when a day is opened twice, and persists it', () => {
    const storage = new FakeStorage();
    const store = createProgressStore(ID, storage);
    store.markOpened(3, d1);
    store.markOpened(3, d2);
    expect(store.openedAt(3)?.toISOString()).toBe(d1.toISOString());
    expect([...store.openedDays()]).toEqual([3]);

    const again = createProgressStore(ID, storage);
    expect(again.openedDays().has(3)).toBe(true);
    expect(again.openedAt(3)?.toISOString()).toBe(d1.toISOString());
  });

  it('persists flags, prefs and visits across stores', () => {
    const storage = new FakeStorage();
    const store = createProgressStore(ID, storage);
    store.setIntroSeen(true);
    store.setCelebrated(true);
    store.setPref('music', true);
    store.setPref('effects', false);
    expect(store.registerVisit()).toBe(1);
    expect(store.registerVisit()).toBe(2);

    const again = createProgressStore(ID, storage).get();
    expect(again.introSeen).toBe(true);
    expect(again.celebrated).toBe(true);
    expect(again.prefs).toEqual({ music: true, effects: false });
    expect(again.visits).toBe(2);
  });

  it('does not share data between calendars with different ids', () => {
    const storage = new FakeStorage();
    createProgressStore('a', storage).markOpened(1, d1);
    const b = createProgressStore('b', storage);
    expect(b.openedDays().size).toBe(0);
    expect(createProgressStore('a', storage).openedDays().has(1)).toBe(true);
  });

  it('ignores invalid days and invalid dates in markOpened', () => {
    const store = createProgressStore(ID, new FakeStorage());
    store.markOpened(0, d1);
    store.markOpened(26, d1);
    store.markOpened(1.5, d1);
    store.markOpened(2, new Date('nope'));
    expect(store.openedDays().size).toBe(0);
  });
});

describe('createProgressStore: corrupt and tampered data', () => {
  it('falls back to defaults on corrupt JSON and backs up the original text', () => {
    const storage = new FakeStorage();
    storage.setItem(storageKey(ID), '{nope');
    const store = createProgressStore(ID, storage);
    expect(store.get().opened).toEqual({});
    expect(store.get().prefs).toEqual({ music: false, effects: true });
    expect(storage.getItem(storageKey(ID) + ':corrupt')).toBe('{nope');
  });

  it('treats valid JSON that is not an object as corrupt', () => {
    for (const raw of ['[]', '5', 'null', '"x"']) {
      const storage = new FakeStorage();
      storage.setItem(storageKey(ID), raw);
      const store = createProgressStore(ID, storage);
      expect(store.get().visits).toBe(0);
      expect(storage.getItem(storageKey(ID) + ':corrupt')).toBe(raw);
    }
  });

  it('drops opened entries outside 1..25, non-numeric or with invalid dates; fills missing prefs', () => {
    const storage = new FakeStorage();
    storage.setItem(
      storageKey(ID),
      JSON.stringify({
        version: 1,
        opened: {
          '3': '2026-12-03T06:00:00.000Z',
          '0': '2026-12-03T06:00:00.000Z',
          '26': '2026-12-03T06:00:00.000Z',
          '-1': '2026-12-03T06:00:00.000Z',
          '03': '2026-12-03T06:00:00.000Z',
          '1.5': '2026-12-03T06:00:00.000Z',
          abc: '2026-12-03T06:00:00.000Z',
          '5': 'not a date',
          '6': 12345,
          '7': null,
          '25': '2026-12-25T06:00:00.000Z',
        },
        introSeen: true,
      }),
    );
    const store = createProgressStore(ID, storage);
    expect([...store.openedDays()].sort((a, b) => a - b)).toEqual([3, 25]);
    expect(Object.keys(store.get().opened).sort()).toEqual(['25', '3']);
    expect(store.get().prefs).toEqual({ music: false, effects: true });
    expect(store.get().introSeen).toBe(true);
    expect(store.get().celebrated).toBe(false);
  });

  it('sanitizes wrongly typed fields', () => {
    const storage = new FakeStorage();
    storage.setItem(
      storageKey(ID),
      JSON.stringify({ opened: [], introSeen: 'yes', celebrated: 1, prefs: { music: 'x', effects: false }, visits: -4 }),
    );
    const data = createProgressStore(ID, storage).get();
    expect(data.opened).toEqual({});
    expect(data.introSeen).toBe(false);
    expect(data.celebrated).toBe(false);
    expect(data.prefs).toEqual({ music: false, effects: false });
    expect(data.visits).toBe(0);
  });
});

describe('createProgressStore: unavailable or failing storage', () => {
  it('works in memory when getItem and setItem throw SecurityError', () => {
    const storage = new FakeStorage();
    storage.getItem = () => {
      throw securityError();
    };
    storage.setItem = () => {
      throw securityError();
    };
    const store = createProgressStore(ID, storage);
    expect(store.persistent).toBe(false);
    expect(() => store.markOpened(4, d1)).not.toThrow();
    expect(store.openedDays().has(4)).toBe(true);
    expect(store.persistent).toBe(false);
  });

  it('works in memory when storage is null', () => {
    const store = createProgressStore(ID, null);
    expect(store.persistent).toBe(false);
    store.markOpened(2, d1);
    expect(store.openedAt(2)?.toISOString()).toBe(d1.toISOString());
  });

  it('does not throw and becomes non-persistent when setItem hits the quota', () => {
    const storage = new FakeStorage();
    const store = createProgressStore(ID, storage);
    expect(store.persistent).toBe(true);
    storage.setItem = () => {
      throw quotaError();
    };
    expect(() => store.markOpened(5, d1)).not.toThrow();
    expect(store.persistent).toBe(false);
    expect(store.openedDays().has(5)).toBe(true);
  });

  it('survives a corrupt backup write that throws', () => {
    const storage = new FakeStorage();
    storage.setItem(storageKey(ID), '{nope');
    storage.setItem = () => {
      throw quotaError();
    };
    expect(() => createProgressStore(ID, storage)).not.toThrow();
  });

  it('uses memory when reading globalThis.localStorage throws or is undefined', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    try {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        get() {
          throw securityError();
        },
      });
      const blocked = createProgressStore(ID);
      expect(blocked.persistent).toBe(false);
      blocked.markOpened(1, d1);
      expect(blocked.openedDays().has(1)).toBe(true);

      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: undefined });
      expect(createProgressStore(ID).persistent).toBe(false);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('defaults to globalThis.localStorage when available', () => {
    const fake = new FakeStorage();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    try {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: fake });
      const store = createProgressStore(ID);
      expect(store.persistent).toBe(true);
      store.markOpened(8, d1);
      expect(fake.getItem(storageKey(ID))).toContain('"8"');
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});

describe('createProgressStore: reset, subscribe and snapshots', () => {
  it('reset removes the key, restores defaults and notifies', () => {
    const storage = new FakeStorage();
    const store = createProgressStore(ID, storage);
    store.markOpened(3, d1);
    store.setPref('music', true);
    const fn = vi.fn();
    store.subscribe(fn);
    store.reset();
    expect(storage.getItem(storageKey(ID))).toBeNull();
    expect(store.get().opened).toEqual({});
    expect(store.get().prefs).toEqual({ music: false, effects: true });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(createProgressStore(ID, storage).openedDays().size).toBe(0);
  });

  it('notifies on every change with the new snapshot, and supports unsubscribe', () => {
    const store = createProgressStore(ID, new FakeStorage());
    const seen: Readonly<ProgressData>[] = [];
    const unsubscribe = store.subscribe((d) => seen.push(d));
    store.markOpened(1, d1);
    store.setIntroSeen(true);
    store.setCelebrated(true);
    store.setPref('effects', false);
    store.registerVisit();
    expect(seen).toHaveLength(5);
    expect(seen[0]?.opened['1']).toBe(d1.toISOString());
    expect(seen[4]?.visits).toBe(1);
    unsubscribe();
    store.markOpened(2, d1);
    expect(seen).toHaveLength(5);
  });

  it('does not notify when markOpened is a no-op', () => {
    const store = createProgressStore(ID, new FakeStorage());
    store.markOpened(1, d1);
    const fn = vi.fn();
    store.subscribe(fn);
    store.markOpened(1, d2);
    expect(fn).not.toHaveBeenCalled();
  });

  it('keeps notifying other listeners if one throws', () => {
    const store = createProgressStore(ID, new FakeStorage());
    const fn = vi.fn();
    store.subscribe(() => {
      throw new Error('boom');
    });
    store.subscribe(fn);
    expect(() => store.setIntroSeen(true)).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('get() returns a snapshot that cannot mutate internal state', () => {
    const store = createProgressStore(ID, new FakeStorage());
    store.markOpened(1, d1);
    const snap = store.get() as ProgressData;
    try {
      snap.opened['2'] = d1.toISOString();
      snap.prefs.music = true;
      snap.visits = 99;
    } catch {
      /* frozen objects may throw in strict mode */
    }
    expect(store.get().opened['2']).toBeUndefined();
    expect(store.get().prefs.music).toBe(false);
    expect(store.get().visits).toBe(0);
    expect(Object.isFrozen(store.get())).toBe(true);
  });

  it('a previously returned snapshot is not altered by later mutations', () => {
    const store = createProgressStore(ID, new FakeStorage());
    const before = store.get();
    store.markOpened(1, d1);
    expect(before.opened).toEqual({});
  });
});

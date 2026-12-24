/** Server rad etgan yozuv ro'yxatda BIR marta turadi (avval IndexedDB va RAM dan ikki marta chiqardi). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { navbatOmbori, navbatniYubor, type NavbatYozuv } from './navbat';

function soxtaIdb() {
  const m = new Map<string, unknown>();
  const soro = <T,>(result: T) => ({ result });
  const db = {
    close() {},
    transaction() {
      const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
        objectStore: () => ({
          put: (y: { id: string }) => { m.set(y.id, y); return soro(y.id); },
          delete: (id: string) => { m.delete(id); return soro(undefined); },
          getAll: () => soro([...m.values()]),
        }),
      };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    },
  };
  return { open: () => { const r: { result: unknown; onsuccess?: () => void } = { result: db }; setTimeout(() => r.onsuccess?.(), 0); return r; } };
}

const yozuv: NavbatYozuv = { id: 'a', tur: 'fakt', kompaniyaId: 1, obyektId: 2, payload: {}, yaratildi: 1, urinish: 0 };

describe('usta navbati', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('rad etilgan yozuv bir marta ko‘rinadi va sababi bilan qoladi', async () => {
    vi.stubGlobal('indexedDB', soxtaIdb());
    const ombor = navbatOmbori('sinov');
    await ombor.qosh(yozuv);
    const h = await navbatniYubor(ombor, async () => ({ ok: false, qayta: false, xato: 'Ruxsat yo‘q' }), () => true, 'sinov');
    expect(h.rad).toBe(1);
    const royxat = await ombor.hammasi();
    expect(royxat.map((y) => [y.id, y.xato])).toEqual([['a', 'Ruxsat yo‘q']]);
  });
});

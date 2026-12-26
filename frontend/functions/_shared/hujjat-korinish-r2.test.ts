import { describe, expect, it, vi } from 'vitest';
import { f2Korinish } from './hujjat-korinish-kesh';

vi.mock('../../src/api/supabase', () => ({ sbT2AktReestrOl: async () => ({ ok: true, toliq: true, qatorlar: [{ id: 3, kompaniya_id: 1, holat: 'tasdiqlangan', versiya: 2 }] }) }));
vi.mock('../../src/lib/hujjat-yozuvchi/korinish', () => ({ hujjatKorinishi: () => [{ nom: 'F-2' }] }));
vi.mock('../../src/lib/xlsx-yacheyka', () => ({ xlsxYacheykaSoni: () => 1 }));
vi.mock('./hujjat-tayyor', () => ({ f2DiskdanTezOl: async () => null }));
vi.mock('./hujjat-ichki', () => ({ ichkiRejimda: async (_c: unknown, f: () => unknown) => f() }));

describe('F-2 ko‘rinishi bir marta quriladi', () => {
  it('Cache API bo‘lmasa ham R2 dan o‘qiladi — ikkinchi so‘rov qayta yasamaydi', async () => {
    const xotira = new Map<string, string>();
    const r2 = {
      put: async (k: string, v: string) => { xotira.set(k, v); },
      get: async (k: string) => (xotira.has(k) ? { body: new Response(xotira.get(k)).body } : null),
      head: async () => null, delete: async () => {},
    };
    const ctx = { request: new Request('https://sinov.test/api/hujjat-yarat'), env: { SUPABASE_URL: 'x', SUPABASE_KEY: 'x', SESSIYA_KALIT: 's', R2_CANONICAL: r2 as never } };
    const yasa = vi.fn(async () => ({ bytes: new Uint8Array([1]), faylNomi: 'f.xlsx', turi: 'f2', davr: null, xesh: 'h' }));
    const p = { actorId: 1, kompaniyaId: 1, obyektId: 8, aktId: 3 };
    const a = await f2Korinish(ctx, p, yasa as never);
    const b = await f2Korinish(ctx, p, yasa as never);
    expect(b).toEqual(a);
    expect(yasa).toHaveBeenCalledTimes(1);
    expect([...xotira.keys()][0]).toMatch(/^korinish\/f2\/[0-9a-f]{64}\.json$/);
  });
});

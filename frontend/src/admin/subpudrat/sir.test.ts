// Subpudratchi koeffitsientni ko'rmaydi: server hali yangilanmagan bo'lsa ham mijozda olib tashlanadi; foiz usuli tayyor narxga aylanadi.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { qamrovOl, qamrovlarOl } from './api';

const javob = (tomon: 'bp' | 'sp') => ({
  ok: true,
  qamrov: { id: 1, tomon, usul: 'koef', qqs_foiz: 12, holat: 'taklif', versiya: 1 },
  versiyalar: [{
    raqam: 1, kim_tomon: 'bp', holat: 'taklif', param: { k: 0.83 },
    qatorlar: [{ qator_id: 2, hajm: 10, nom: 'Ish', birlik: 'm3', ish_narx: 120, birlik_narx: null, summa: 1200, bolalar: [] }],
  }],
  qamrovlar: [{ id: 1, tomon, usul: 'koef' }],
});
const ulash = (tomon: 'bp' | 'sp') => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(javob(tomon)), { status: 200, headers: { 'Content-Type': 'application/json' } })));
afterEach(() => { vi.unstubAllGlobals(); });

describe('subpudratchi javobi', () => {
  it('SP: koeffitsient va usul nomi yo‘q, tayyor narx birlik narx bo‘lib turadi', async () => {
    ulash('sp');
    const r = await qamrovOl(3, 1);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(JSON.stringify(r.natija)).not.toMatch(/koef|0\.83/);
    expect(r.natija.qamrov).toMatchObject({ usul: 'birlik', hajm_gina: true, eski_server: true });
    expect(r.natija.versiyalar[0].qatorlar[0].birlik_narx).toBe(120);
    const ro = await qamrovlarOl(3);
    expect(ro.ok && ro.natija[0].usul).toBe('birlik');
  });

  it('bosh pudratchi usul va qiymatini ko‘radi', async () => {
    ulash('bp');
    const r = await qamrovOl(1, 1);
    expect(r.ok && r.natija.qamrov.usul).toBe('koef');
    expect(r.ok && r.natija.versiyalar[0].param.k).toBe(0.83);
  });
});

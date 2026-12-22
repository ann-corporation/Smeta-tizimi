import { describe, expect, it, vi } from 'vitest';

// Qoida 16: server har joyda faqat { ok: true } qaytaradi — kutilgan ro'yxat yo'q. Yig'uvchilar tashlamasligi va har bo'lim
// `{ ok: false, sabab }` bo'lishi shart (bo'sh ro'yxat «hech narsa yo'q» bo'lib ko'rinmasin).
vi.mock('./supabase', () => ({ sbOqi: async () => ({ ok: true }) }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: async () => ({ json: async () => ({ ok: true }) }) }));
vi.mock('./t2-ombor', () => ({ omborKontekst: async () => ({ ok: true }), omborHisobot: async () => ({ ok: true }) }));
vi.mock('./t2-naryad', () => ({ naryadlarOl: async () => ({ ok: true }), naryadOl: async () => ({ ok: true }) }));
vi.mock('./t2-hr', () => ({ hrXodimlarOl: async () => ({ ok: true }), hrOyOl: async () => ({ ok: true }) }));
vi.mock('./t2-ijro', () => ({ sbAosrV2Ol: async () => ({ ok: true }), sbLabProtokollarOl: async () => ({ ok: true }), SINOV_NATIJA_NOM: {}, SINOV_TURI_NOM: {} }));
vi.mock('./t2-aosr', () => ({ sbAosrCoverageOl: async () => ({ ok: true }) }));
vi.mock('./t2-zayavka', () => ({ sbZayavkalarOl: async () => ({ ok: true }) }));
vi.mock('./t2-grafik-avto', () => ({ grafikOl: async () => ({ ok: true }) }));
vi.mock('./t2-tomon', () => ({ murojaatlarOl: async () => ({ ok: true, natija: { ok: true } }) }));
vi.mock('./t2-foto-dalil', () => ({ fotoRoyxatOl: async () => ({ ok: true }) }));
vi.mock('./t2-nuqson-royxat', () => ({ kamchiliklarKeshdan: async () => ({ ok: true }) }));
vi.mock('./t2-hse', () => ({ hseRoyxatOl: async () => ({ ok: true }) }));
vi.mock('./ogir-sorov-navbat', () => ({ ogirYuklashKut: async () => undefined }));

import { bugunManbaOl, brigadaManbaOl, haftalikManbaOl, ijroManbaOl, kirimlarOl, kuzatuvManbaOl } from './t2-quruvchi';

const p = { kompaniyaId: 1, obyektId: 2, obyektNom: 'Объект', dan: '2026-12-01', gacha: '2026-12-07' };

describe('t2-quruvchi: { ok: true } -only javobida chegarada tekshiruv', () => {
  it('kirimlarOl', async () => { expect((await kirimlarOl(p)).ok).toBe(false); });
  it('brigadaManbaOl', async () => {
    const r = await brigadaManbaOl(p);
    expect([r.fakt.ok, r.odam.ok, r.naryad.ok]).toEqual([false, false, false]);
  });
  it('bugunManbaOl', async () => {
    const r = await bugunManbaOl({ kompaniyaId: 1, obyektId: 2, bugun: '2026-12-22' });
    expect(Object.values(r).map((x) => x.ok)).toEqual([false, false, false, false, false]);
  });
  it('ijroManbaOl', async () => { expect((await ijroManbaOl({ kompaniyaId: 1, obyektId: 2 })).ok).toBe(false); });
  it('kuzatuvManbaOl', async () => {
    const r = await kuzatuvManbaOl({ kompaniyaId: 1, obyektId: 2 });
    expect([r.kamchilik.ok, r.hse.ok]).toEqual([false, false]);
  });
  it('haftalikManbaOl', async () => {
    const r = await haftalikManbaOl(p);
    expect(Object.values(r.manba).every((x) => x.ok === false)).toBe(true);
    expect(r.grafik.ok).toBe(false);
  });
});

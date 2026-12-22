import { describe, expect, it, vi } from 'vitest';

// Server har joyda faqat { ok: true } qaytaradi: kutilgan ro'yxat yo'q — sahifa yiqilmasligi, bo'lim «yo'q» bo'lishi kerak (qoida 16).
vi.mock('./supabase', () => ({ sbOqi: async () => ({ ok: true }) }));
vi.mock('./vaqtli-fetch', () => ({ vaqtliOqish: async () => ({ json: async () => ({ ok: true }) }) }));
vi.mock('./t2-naryad', () => ({ naryadlarOl: async () => ({ ok: true }) }));
vi.mock('./t2-hr', () => ({ hrXodimlarOl: async () => ({ ok: true }), hrOyOl: async () => ({ ok: true }) }));
vi.mock('./t2-ijro', () => ({ sbAosrV2Ol: async () => ({ ok: true }), sbLabProtokollarOl: async () => ({ ok: true }), SINOV_NATIJA_NOM: {}, SINOV_TURI_NOM: {} }));
vi.mock('./t2-tomon', () => ({ murojaatlarOl: async () => ({ ok: true, natija: { ok: true } }) }));
vi.mock('./t2-foto-dalil', () => ({ fotoRoyxatOl: async () => ({ ok: true }) }));
vi.mock('./t2-ombor', () => ({ omborKontekst: async () => ({ ok: true }), omborHisobot: async () => ({ ok: true }) }));

import { ishJurnaliManbalari } from './t2-ish-jurnali';

describe('ishJurnaliManbalari: chegarada tekshiruv', () => {
  it('{ ok: true } javobida hech narsa tashlamaydi; har manba ok:false', async () => {
    const m = await ishJurnaliManbalari({ kompaniyaId: 1, obyektId: 2, obyektNom: 'Объект', dan: '2026-12-01', gacha: '2026-12-07' });
    for (const x of Object.values(m)) expect(x.ok).toBe(false);
  });
});

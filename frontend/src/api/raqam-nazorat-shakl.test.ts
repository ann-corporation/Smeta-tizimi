import { describe, expect, it } from 'vitest';
import { raqamHisobTekshir, raqamKompaniyaTekshir } from './t2-document-control';

describe('Raqamlar nazorati: kutilmagan javob sahifani yiqitmaydi', () => {
  it('obyektlar yoki topilmalar massiv bo‘lmasa SHAKL xatosi (bo‘sh ro‘yxat emas: «farq topilmadi» deb ko‘rsatilmaydi)', () => {
    for (const d of [null, undefined, {}, { ok: true }, { ok: true, obyektlar: [] }, { ok: true, topilmalar: [] }, { ok: true, obyektlar: {}, topilmalar: [] }]) {
      expect(() => raqamKompaniyaTekshir(d)).toThrow(expect.objectContaining({ code: 'SHAKL' }));
    }
  });

  it('obyekt natijasi buzuq bo‘lsa natija null (hali hisoblanmagan), qolgan obyektlar saqlanadi', () => {
    const r = raqamKompaniyaTekshir({
      ok: true, kompaniya_id: 1, tayyor_soni: 2, hisoblanmoqda_soni: 0, yangi_hisoblandi: 0, topilmalar: [],
      obyektlar: [
        { obyekt_id: 1, obyekt_nom: 'A', holat: 'tayyor', natija: { ok: true, jami: {}, aktlar: 'x', topilmalar: [] } },
        { obyekt_id: 2, obyekt_nom: 'B', holat: 'tayyor', natija: { ok: true, jami: { aktlar: 0 }, aktlar: [], topilmalar: [] } },
        null,
      ],
    });
    expect(r.obyektlar).toHaveLength(2);
    expect(r.obyektlar[0].natija).toBeNull();
    expect(r.obyektlar[1].natija?.aktlar).toEqual([]);
  });

  it('hisob yo‘lida qadamlar massiv bo‘lmasa SHAKL xatosi', () => {
    expect(() => raqamHisobTekshir({ ok: true })).toThrow(expect.objectContaining({ code: 'SHAKL' }));
    expect(raqamHisobTekshir({ ok: true, akt_id: 1, qadamlar: [], jami: {}, qogoz: {} }).qadamlar).toEqual([]);
  });
});

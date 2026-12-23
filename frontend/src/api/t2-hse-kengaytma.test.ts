import { describe, expect, it } from 'vitest';
import { hseKengaytmaTekshir, hseXato } from './t2-hse';

describe('hseKengaytmaTekshir — server javobi chegarada tekshiriladi', () => {
  it('{ ok: true } yolg‘iz — oddiy xato, yiqilmaydi', () => {
    const r = hseKengaytmaTekshir({ ok: true });
    expect(r.ok).toBe(false);
    const c = hseKengaytmaTekshir({ ok: true }, 'choralar');
    expect(c.ok).toBe(false);
  });
  it('ro‘yxat massiv emas — xato, qaysi ro‘yxat ekanini aytadi', () => {
    const r = hseKengaytmaTekshir({ ok: true, bugun: '2026-12-22', obyektlar: [], odamlar: {}, keldi: [], instruktaj: [], guvohnomalar: [], siz: [], naryadlar: [], hodisalar: [], choralar: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('odamlar');
  });
  it('server kodi (ok:false) xato sifatida qaytadi', () => {
    const r = hseKengaytmaTekshir({ ok: false, code: 'OBYEKT_YOQ' });
    expect(r).toEqual({ ok: false, error: 'OBYEKT_YOQ' });
  });
  it('to‘g‘ri javob normallashadi; buzuq qatorlar tashlanadi; noma’lum — null (0 emas)', () => {
    const r = hseKengaytmaTekshir({
      ok: true, bugun: '2026-12-22', sozlama: { takroriy_davr_oy: 3 }, tabel_bor: true,
      obyektlar: [{ id: 1, nom: 'A' }, { id: 'x' }], odamlar: [{ kadr_id: 10, ism: 'Aliyev A.', lavozim: null, obyektlar: [1] }], keldi: [10, 'x'],
      instruktaj: [{ kadr_id: 10, tur: 'kirish', obyekt_id: 1, sana: '2026-12-01' }, { kadr_id: 10, tur: 'yoq', obyekt_id: 1, sana: '2026-12-01' }],
      guvohnomalar: [{ id: 1, kadr_id: 10, tur: 'tibbiy', amal_gacha: '2027-01-01', bekor: false }],
      siz: [{ id: 1, kadr_id: 10, kod: 'kaska', nom: 'Каска', soni: 1, berildi: '2026-12-01', muddat_oy: null, keyingi: null, imzo: true, bekor: false }],
      naryadlar: [{ id: 5, obyekt_id: 1, raqam: 'НД-2026-001', ish_turi: 'balandlik', dan: '2026-12-20', gacha: '2026-12-30', holat: 'ochiq', choralar: [{ matn: 'X', bajarildi: true }], azolar: [{ kadr_id: 10, faol: true }] }],
      hodisalar: [], choralar: [{ id: 1, manba: 'tekshiruv', matn: 'To‘siq', masul: 'Usta', muddat: '2026-12-25', holat: 'ochiq' }, { id: 2 }],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.takroriyDavrOy).toBe(3);
    expect(r.obyektlar).toEqual([{ id: 1, nom: 'A' }]);
    expect(r.keldi).toEqual([10]);
    expect(r.instruktaj).toHaveLength(1);
    expect(r.siz[0].keyingi).toBeNull();
    expect(r.guvohnomalar[0].guruh).toBeNull();
    expect(r.naryadlar[0].choralar).toEqual([{ kod: null, matn: 'X', bajarildi: true }]);
    expect(r.choralar.map((c) => c.id)).toEqual([1]);
  });
  it('xato kodlari odam tiliga o‘giriladi', () => {
    expect(hseXato({ code: 'FUNKSIYA_YOQ' })).toContain('yoqilmagan');
    expect(hseXato({ code: 'UZAYTIRISH_BIR_MARTA' })).toContain('bir marta');
    expect(hseXato({ error: 'PERMISSION_DENIED' })).toBe('Bu amal uchun ruxsatingiz yo‘q.');
  });
});

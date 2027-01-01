import { describe, expect, it } from 'vitest';
import { m29Hisobla, type M29Kirish } from './index';

// Sintetik. Kirimdagi «buyurtmachi bergan» belgisi: M-29 da alohida ko'rinadi, jamilarni o'zgartirmaydi.
const S: M29Kirish = {
  smeta: [{ id: 1, ota_id: null, tur: 'bl', kod: 'Е1', nom: 'Стяжка', birlik: 'м2', hajm: 100, narx: null, norma: null, kat: null }, { id: 2, ota_id: 1, tur: 'rs', kod: null, nom: 'Цемент', birlik: 'т', hajm: 50, narx: 10, norma: 0.5, kat: 'МАТ' }],
  f2: [{ qator_id: 1, oy: '2026-11-01', hajm: 60, akt_holat: 'tasdiqlangan' }], kochirish: [],
  sklad: [{ operatsiya: 'prixod', sana: '2026-10-05', nomi: 'Цемент', birligi: 'т', obyomi: 45 }, { operatsiya: 'rasxod', sana: '2026-11-10', nomi: 'Цемент', birligi: 'т', obyomi: 20 }],
};
const b = (miqdor: number | null, sana = '2026-10-05') => ({ sana, nomi: 'Цемент', birligi: 'т', miqdor });
const mat = (oz: Partial<M29Kirish>, davr = '2026-11') => m29Hisobla({ ...S, ...oz }, davr).guruhlar[0].materiallar[0];

describe('M-29: buyurtmachi bergan material', () => {
  it('hammasi buyurtmachiniki: olingan 45, sarf 20, qaytariladigan 25; boshqa raqamlar o‘zgarmaydi', () => {
    const m = mat({ buyurtmachi: [b(45)] }), eski = mat({});
    expect(m.buyurtmachi).toMatchObject({ oy: 0, jami: 45, soniJami: 1, aralash: false, qoldiq: 25 });
    const { buyurtmachi: _b, ...qolgan } = m; const { buyurtmachi: _e, ...eskiQolgan } = eski; expect(qolgan).toEqual(eskiQolgan);
  });
  it('o‘zimizniki ham kelgan: aralash, qoldiq noma‘lum', () => expect(mat({ buyurtmachi: [b(30)] }).buyurtmachi).toMatchObject({ jami: 30, aralash: true, qoldiq: null }));
  it('markazda turibdi, obyektga qismi berilgan: qoldiq to‘liq olingandan hisoblanadi', () => expect(mat({ buyurtmachi: [b(60)] }).buyurtmachi).toMatchObject({ jami: 60, aralash: false, qoldiq: 40 }));
  it('markazda o‘zimizniki ham bor: obyektga qaysi biri berilgani noma’lum', () => expect(mat({ buyurtmachi: [{ ...b(60), aralash: true }] }).buyurtmachi).toMatchObject({ jami: 60, aralash: true, qoldiq: null }));
  it('miqdori yoki ko‘chirishi noma‘lum: 0 emas', () => {
    expect(mat({ buyurtmachi: [b(null)] }).buyurtmachi).toMatchObject({ jami: null, qoldiq: null });
    expect(mat({ buyurtmachi: [b(45)], kochirish: null }).buyurtmachi).toMatchObject({ jami: 45, qoldiq: null });
  });
  it('keyingi oyda kelgani shu oy hisobotiga kirmaydi', () => expect(mat({ buyurtmachi: [b(45, '2026-12-01')] }).buyurtmachi).toBeNull());
  it('o‘qilmadi — «yo‘q» deyilmaydi; so‘ralmagan — hech narsa', () => {
    expect(m29Hisobla({ ...S, buyurtmachi: null }, '2026-11').buyurtmachiOqilmagan).toBe(true); expect(m29Hisobla(S, '2026-11')).not.toHaveProperty('buyurtmachiOqilmagan');
  });
  it('smetada va obyektda yo‘q, faqat markazda turgani ham ko‘rinadi', () => {
    const n = m29Hisobla({ ...S, buyurtmachi: [{ sana: '2026-11-02', nomi: 'Плитка', birligi: 'м2', miqdor: 7 }] }, '2026-11');
    expect(n.smetadaYoq).toEqual([expect.objectContaining({ nomi: 'Плитка', chiqimJami: 0, buyurtmachi: expect.objectContaining({ jami: 7, qoldiq: 7 }) })]);
  });
});

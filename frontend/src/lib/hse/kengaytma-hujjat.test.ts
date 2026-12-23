import { describe, expect, it } from 'vitest';
import { kengHujjatYoz, kengToliqligi, type KengHujjatKirish } from './kengaytma-hujjat';

const K: KengHujjatKirish = {
  tashkilot: 'Namuna MChJ', obyekt: 'Obyekt A', bugun: '2026-12-22',
  odamlar: [{ kadrId: 10, ism: 'Aliyev A.', lavozim: 'Montajchi', obyektlar: [1] }],
  naryad: {
    id: 1, obyektId: 1, raqam: 'НД-2026-001', ishTuri: 'balandlik', ishNomi: 'Fasad montaji', ishJoyi: '3-qavat', xavf: null, dan: '2026-12-20', gacha: '2027-01-03',
    beruvchi: 'Beruvchi B.', rahbar: 'Rahbar R.', ishlabChiqaruvchi: 'Prorab P.', choralar: [{ kod: 'tosiq', matn: 'Ограждения', bajarildi: true }, { kod: null, matn: 'Инструктаж', bajarildi: false }],
    uzaytirish: [{ gacha: '2027-01-10', sabab: 'Ob-havo' }], holat: 'ochiq', yopildi: null, yopishIzoh: null, versiya: 2, azolar: [{ kadrId: 10, faol: true }],
  },
  kadrId: 10,
  siz: [{ id: 1, kadrId: 10, kod: 'kaska', nom: 'Каска защитная', olcham: null, soni: 1, berildi: '2026-12-01', muddatOy: null, keyingi: null, imzo: false, bekor: false }],
  hodisa: {
    id: 7, obyektId: 1, raqam: 'Н1-2026-001', turi: 'baxtsiz', sana: '2026-12-20', soat: '10:30', joy: '3-qavat', hodisaTuri: 'yiqilish_balandlik', ogirlik: 'yengil',
    tavsif: 'Havozadan tushayotganda muvozanatni yo‘qotdi.', jabrlanuvchilar: [{ ism: 'Aliyev A.', kadrId: 10, lavozim: null, tashxis: 'Lat', buzilish: null }], guvohlar: [],
    sabablar: ['siz_ishlatilmadi'], sababIzoh: null, buzilganTalab: null, javobgarlar: [], komissiya: [{ ism: 'K1', kadrId: null, lavozim: null, tashxis: null, buzilish: null }],
    mast: null, uskuna: null, holat: 'tergov', versiya: 1,
  },
  choralar: [], guvohnomalar: [{ id: 1, kadrId: 10, tur: 'tibbiy', raqam: null, berilgan: null, amalGacha: '2026-12-01', guruh: null, tashkilot: null, bekor: false }],
};

describe('kengaytma hujjatlari', () => {
  it('to‘liqlik: yetishmaganlar aniq aytiladi (o‘ylab to‘ldirilmaydi)', () => {
    expect(kengToliqligi('naryad', K).map((x) => x.nom)).toEqual(['Меры безопасности', 'Опасные факторы']);
    expect(kengToliqligi('siz_kartochka', K).map((x) => x.nom)).toEqual(['Подпись']);
    expect(kengToliqligi('akt_n1', K).map((x) => x.nom)).toEqual(['Комиссия', 'Мероприятия']);
    expect(kengToliqligi('guvohnoma_reestr', K)).toEqual([]);
    expect(kengToliqligi('guvohnoma_reestr', { ...K, tashkilot: null }).map((x) => x.nom)).toEqual(['Организация']);
  });
  it('har tur .xlsx bo‘lib yoziladi', () => {
    for (const tur of ['naryad', 'siz_kartochka', 'akt_n1', 'guvohnoma_reestr'] as const) {
      const r = kengHujjatYoz(tur, K);
      expect(r.bytes.length, tur).toBeGreaterThan(1000);
      expect(r.bytes[0]).toBe(0x50); // PK (zip)
      expect(r.faylNomi).toMatch(/\.xlsx$/);
    }
    expect(kengHujjatYoz('naryad', K).faylNomi).toContain('НД-2026-001');
  });
});

import { describe, expect, it } from 'vitest';
import type { F2Tekshiruv, NazoratUy } from '../../api/t2-nazorat';
import { nazoratOqi, nazoratTekshirMatni, qabulTekshirMatni } from './nazorat-vositalar';
import { FAQAT_OQISH_SAHIFALAR, SAHIFALAR, SAHIFA_VOSITALARI, YOZUVSIZ_AMALLAR, oqishNatijalari, sahifaJavobiniTekshir, sahifaSxema, sahifaTuri } from './protokol';
import { NAZORAT_YORDAM_TIZIM, QABUL_YORDAM_TIZIM, SAHIFA_TIZIM } from './prompt';

const f2: F2Tekshiruv = {
  akt_id: 5,
  xulosa: { jami_qator: 10, yashirin_qator: 3, akt_tasdiqlangan: 1, akt_kutmoqda: 1, akt_yoq: 1, fakt_korinadi: true, hajm_oshgan: 1, fakt_yoq: 0 },
  muammolar: [
    { qator_id: 11, kod: 'Е06-001', nom: 'Beton', birlik: 'm3', f2_hajm: 40, fakt_hajm: 30, yashirin: true, akt_holat: null, muammo: 'akt_yoq' },
    { qator_id: 12, kod: null, nom: 'Armatura', birlik: 't', f2_hajm: 5, fakt_hajm: 3, yashirin: false, akt_holat: null, muammo: 'hajm_oshgan' },
  ],
};
const uy: NazoratUy = {
  obyektlar: [{ obyekt_id: 3, ochiq_pred: 2, tekshirishda: 1, kechikkan: 1, aosr_kutayotgan: 4, f2_kutayotgan: 0, oxirgi_tekshiruv: '2026-12-01' }],
  jami: { aosr_kutayotgan: 4, f2_kutayotgan: 0, pred_ochiq: 2, pred_qayta_tekshiruv: 1, pred_kechikkan: 1, bugungi_tekshiruv: 0, qoralama_tekshiruv: 0 },
};

// Boshqa sahifalardagi barcha yozuv amallari — nazorat/qabul da hech biri o'tmasligi kerak.
const YOZUV_AMALLARI = [...new Set(SAHIFALAR.flatMap((s) => SAHIFA_VOSITALARI[s].amal))].filter((a) => !YOZUVSIZ_AMALLAR.includes(a));

describe('nazorat / qabul — faqat o‘qish sahifalari (P15)', () => {
  it('sahifa turlari tanilgan va har biriga o‘z prompti tanlanadi', () => {
    expect(sahifaTuri('nazorat')).toBe('nazorat'); expect(sahifaTuri('qabul')).toBe('qabul');
    expect(SAHIFA_TIZIM.nazorat).toBe(NAZORAT_YORDAM_TIZIM); expect(SAHIFA_TIZIM.qabul).toBe(QABUL_YORDAM_TIZIM);
    expect(NAZORAT_YORDAM_TIZIM).toMatch(/АОСР yo'q/); expect(NAZORAT_YORDAM_TIZIM).toMatch(/АОСР kutmoqda/); expect(NAZORAT_YORDAM_TIZIM).toMatch(/faktdan katta/);
    expect(QABUL_YORDAM_TIZIM).toMatch(/laboratoriya/i); expect(QABUL_YORDAM_TIZIM).toMatch(/murojaat/);
  });
  it('amal ro‘yxatida faqat yozuvsiz «korsat»; o‘qish — tekshir, holat', () => {
    for (const s of FAQAT_OQISH_SAHIFALAR) {
      expect(SAHIFA_VOSITALARI[s].amal).toEqual(['korsat']);
      expect(SAHIFA_VOSITALARI[s].oqish).toEqual(['tekshir', 'holat']);
      expect(sahifaSxema(s).schema.properties.amallar.items.properties.tur.enum).toEqual(['korsat']);
    }
  });
  it('har qanday yozuv amali protokolda tashlanadi', () => {
    expect(YOZUV_AMALLARI.length).toBeGreaterThan(8);
    for (const s of FAQAT_OQISH_SAHIFALAR) {
      const out = sahifaJavobiniTekshir({ javob: 'x', savollar: [], oqish: [{ vosita: 'qidir', arg: 'a' }, { vosita: 'tekshir', arg: null }],
        amallar: [...YOZUV_AMALLARI.map((tur) => ({ tur, qator: 11, qiymat: '1', izoh: '' })), { tur: 'korsat', qator: 11, qiymat: null, izoh: 'ko‘r' }] }, s);
      expect(out.amallar).toEqual([{ tur: 'korsat', qator: 11, qiymat: null, izoh: 'ko‘r' }]);
      expect(out.oqish).toEqual([{ vosita: 'tekshir', arg: null }]);
      expect(oqishNatijalari([{ vosita: 'narx', natija: 'x' }, { vosita: 'holat', natija: 'y' }], s).map((n) => n.vosita)).toEqual(['holat']);
    }
  });
});

describe('nazorat o‘qish vositalari', () => {
  it('tekshir: belgilar, raqamlar va [#id]', () => {
    const t = nazoratTekshirMatni(f2);
    expect(t).toContain('[#11]'); expect(t).toContain('АОСР yo‘q'); expect(t).toContain('hajm faktdan katta'); expect(t).toContain('F-2 40 | fakt 30');
  });
  it('fakt ko‘rinmasa 0 emas — «ochmagan»', () => {
    const t = nazoratTekshirMatni({ ...f2, xulosa: { ...f2.xulosa, fakt_korinadi: false, hajm_oshgan: null }, muammolar: [] });
    expect(t).toContain('ochmagan'); expect(t).not.toContain('hajmi faktdan katta 0');
  });
  it('qabul chek-listi: ochiq bandlar, lab «mos emas», ma’lumotsiz band tayyor emas', () => {
    const lab = [{ id: 9, raqam: 'P-1', sana: null, sinov_turi: 'siqilish', konstruksiya: 'poydevor', marka: 'B25', natija: 'mos_emas', laboratoriya: null, document_id: null, fayl: null },
      { id: 10, raqam: 'P-2', sana: null, sinov_turi: null, konstruksiya: null, marka: null, natija: 'mos', laboratoriya: null, document_id: null, fayl: null }];
    const t = nazoratOqi('qabul', { uy, f2, lab, obyektId: 3 }, { vosita: 'tekshir', arg: null });
    expect(t).toContain('АОСР: OCHIQ (5)'); expect(t).toContain('Laboratoriya «mos emas»: OCHIQ (1)'); expect(t).toContain('[#9]'); expect(t).not.toContain('[#10]');
    expect(qabulTekshirMatni({ obyekt: null, f2: null, lab: null })).toContain('TEKSHIRIB BO‘LMADI');
    expect(nazoratOqi('nazorat', { uy, f2, lab: null, obyektId: 3 }, { vosita: 'holat', arg: null })).toContain('obyekt [#3]');
  });
});

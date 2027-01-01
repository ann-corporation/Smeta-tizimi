import { describe, expect, it } from 'vitest';
import {
  avansKatak, avansQoldiqKatak, paramFarqi, qabulXatosi, qaytarishVaqtiKatak, shaklQur, shartnomaHisobi, tolovParamTekshir, ushlanmaJamiKatak, yakuniyQabulTekshir, zachetKatak,
  type ShartnomaHisob, type TolovParam,
} from './shart';

const P: TolovParam = { versiya: 3, retention_foiz: null, retention_baza: null, avans_zachet_foiz: 0, kafolat_oy: 12, yakuniy_qabul_sana: null };
const ret = (summa: number | null, holat: string, sana: string | null = null) => ({ summa, holat, qaytarish_sanasi: sana, baza_sabab: null });
const akt = (id: number, r: object, z: object = {}) => ({ akt_id: id, raqam: String(id), oy: `2026-0${id}-01`, retention: r, avans_zachet: z, tolangan_aktga_qqs_bilan: null });
const javob = (hisob: object, aktlar: object[], kreditor = false) => {
  const q = { shartnoma_id: 9, hisob: { parametr: { retention_foiz: 5, avans_zachet_foiz: 30, retention_baza_amal: kreditor ? 'f2_ustamali' : 'f3_qqs' }, avans_soni: 0, ...hisob }, ...(kreditor ? { sub_aktlar: aktlar } : { aktlar }) };
  return { ok: true, yuqori: kreditor ? [] : [{ shartnoma_id: 8 }, q], quyi: kreditor ? [q] : [] };
};
const H = (hisob: object, aktlar: object[] = [], kreditor = false) => shartnomaHisobi(javob(hisob, aktlar, kreditor), 9) as ShartnomaHisob;

describe('parametr: bo‘sh = belgilanmagan (null), 0 emas', () => {
  it('server qatori: null null bo‘lib, 0 nol bo‘lib qoladi', () => {
    const p = tolovParamTekshir({ versiya: 3, retention_foiz: null, retention_baza: 'boshqa', avans_zachet_foiz: '0', kafolat_oy: 12, yakuniy_qabul_sana: '2026-06-30T00:00:00' })!;
    expect(p).toEqual({ ...P, yakuniy_qabul_sana: '2026-06-30' });
    expect(shaklQur(p)).toEqual({ retention_foiz: '', retention_baza: '', avans_zachet_foiz: '0', kafolat_oy: '12' });
  });
  it('ustun kelmagan (eski server) — o‘qilmadi, «belgilanmagan» deb yolg‘on aytilmaydi', () => { expect(tolovParamTekshir({ versiya: 1 })).toBeNull(); });
  it('faqat o‘zgargan kalit ketadi; tozalangan maydon — null; vergul ishlaydi', () => {
    expect(paramFarqi(P, { retention_foiz: '2,5', retention_baza: 'f2_ustamali', avans_zachet_foiz: '', kafolat_oy: '12' }))
      .toEqual({ ok: true, param: { retention_foiz: 2.5, retention_baza: 'f2_ustamali', avans_zachet_foiz: null } });
    expect(paramFarqi(P, shaklQur(P))).toEqual({ ok: true, param: {} });
  });
  it.each([['retention_foiz', '101'], ['retention_foiz', '-1'], ['avans_zachet_foiz', 'besh'], ['kafolat_oy', '12.5'], ['kafolat_oy', '241']] as const)('%s = %s rad etiladi', (k, v) => {
    expect(paramFarqi(P, { ...shaklQur(P), [k]: v })).toEqual({ ok: false, kalit: k });
  });
});

describe('server hisobi', () => {
  it('jami serverdan; qaytarish vaqti kelgan — faqat shu holatdagi aktlar', () => {
    const h = H({ retention_jami: 84, avans_soni: 1, avans_qqs_bilan: 300, zachet_jami_qqs_bilan: 120, avans_qoldiq_qqs_bilan: 180 },
      [akt(2, ret(28, 'ushlanmoqda', '2099-01-01')), akt(1, ret(56, 'qaytarish_vaqti', '2026-01-31'))]);
    expect(h.aktlar.map((a) => a.id)).toEqual([1, 2]);
    expect([ushlanmaJamiKatak(h), qaytarishVaqtiKatak(h), avansKatak(h), zachetKatak(h), avansQoldiqKatak(h)].map((k) => k.qiymat)).toEqual([84, 56, 300, 120, 180]);
  });
  it('foiz belgilanmagan — hech bir ushlanma raqami yo‘q', () => {
    const h = H({ parametr: { retention_foiz: null, retention_baza_amal: 'f3_qqs' }, retention_jami: null }, [akt(1, ret(null, 'nomalum'))]);
    expect(ushlanmaJamiKatak(h)).toEqual({ qiymat: null, sabab: 'belgilanmagan' }); expect(qaytarishVaqtiKatak(h)).toEqual({ qiymat: null, sabab: 'belgilanmagan' });
  });
  it('foiz 0 — ongli nol; akt yo‘q — «akt yo‘q»; bazasi noma‘lum akt — jami ham noma‘lum', () => {
    expect(ushlanmaJamiKatak(H({ parametr: { retention_foiz: 0 }, retention_jami: 0 }, [akt(1, ret(0, 'yoq'))]))).toEqual({ qiymat: 0 });
    expect(ushlanmaJamiKatak(H({ retention_jami: null }))).toEqual({ qiymat: null, sabab: 'akt_yoq' });
    expect(qaytarishVaqtiKatak(H({ retention_jami: null, retention_nomalum_akt: 1 }, [akt(1, ret(56, 'qaytarish_vaqti', '2026-01-31')), akt(2, ret(null, 'baza_nomalum'))]))).toEqual({ qiymat: null, sabab: 'baza_nomalum' });
  });
  it('yakuniy qabul sanasi yo‘q — qaytarish vaqti noma‘lum, 0 emas; sanasi bor lekin kelmagan — 0', () => {
    expect(qaytarishVaqtiKatak(H({ retention_jami: 56 }, [akt(1, ret(56, 'ushlanmoqda', null))]))).toEqual({ qiymat: null, sabab: 'sana_yoq' });
    expect(qaytarishVaqtiKatak(H({ retention_jami: 56 }, [akt(1, ret(56, 'ushlanmoqda', '2099-01-01'))]))).toEqual({ qiymat: 0 });
  });
  it('avans: to‘lov yo‘q / foiz belgilanmagan / sub shartnoma — har biri o‘z sababi bilan', () => {
    expect(zachetKatak(H({}))).toEqual({ qiymat: null, sabab: 'avans_yoq' });
    const a = { avans_soni: 1, avans_qqs_bilan: 300, zachet_jami_qqs_bilan: null, avans_qoldiq_qqs_bilan: null };
    expect(zachetKatak(H({ ...a, parametr: { retention_foiz: 5, avans_zachet_foiz: null } }))).toEqual({ qiymat: null, sabab: 'belgilanmagan' });
    expect(avansQoldiqKatak(H(a))).toEqual({ qiymat: null, sabab: 'akt_summa_nomalum' });
    const k = H(a, [{ id: 4, raqam: 'S', oy: '2026-01-01', retention: ret(5, 'ushlanmoqda', '2099-01-01') }, { id: 5, holat: 'yuborilgan' }], true);
    expect([k.yonalish, k.baza, k.aktlar.length, zachetKatak(k)]).toEqual(['kreditor', 'sub_akt_qqs_siz', 1, { qiymat: null, sabab: 'daraja_mos_emas' }]);
  });
  it('shartnoma zanjirda yo‘q — null; buzuq javob — shakl', () => {
    expect(shartnomaHisobi(javob({}, []), 77)).toBeNull(); expect(shartnomaHisobi({ ok: true }, 9)).toBe('shakl'); expect(shartnomaHisobi(null, 9)).toBe('shakl');
  });
});

describe('yakuniy qabul', () => {
  it('kafolat muddati noma‘lum — tugash null; tarix saqlanadi', () => {
    const y = yakuniyQabulTekshir({ versiya: 4, sana: '2026-06-30', hujjat_ref: 'Акт № 5', kafolat_oy: null, kafolat_tugash: null, kafolat_tugagan: null, yopiq_obyekt_soni: 2, obyekt_sanalari: [{ obyekt_id: 1, nom: 'O', sana: null }], tarix: [{ id: 1, amal: 'yozildi', sana: '2026-06-30' }, { id: 2, amal: 'x' }] })!;
    expect([y.kafolatTugash, y.kafolatTugagan, y.obyektSanalari.length, y.tarix.length]).toEqual([null, null, 0, 1]);
    expect([y.yopiqObyektSoni, yakuniyQabulTekshir({ versiya: 1, tarix: [] })!.yopiqObyektSoni]).toEqual([2, 0]);
    expect(yakuniyQabulTekshir({ versiya: 4 })).toBeNull();
  });
  it('tarix vaqti Toshkent sanasida: UTC da 20:30 — ertangi kun', () => {
    const y = yakuniyQabulTekshir({ versiya: 1, tarix: [{ id: 1, amal: 'yozildi', sana: '2026-12-30', yaratildi: '2026-12-30T20:30:00.123456+00:00' }, { id: 2, amal: 'bekor', yaratildi: null }] })!;
    expect(y.tarix.map((x) => [x.sana, x.yaratildi])).toEqual([['2026-12-30', '2026-12-31'], [null, null]]);
  });
  it('kelajak, hujjatsiz, sababsiz tuzatish/bekor — rad', () => {
    const f = { sana: '2026-06-30', hujjat: 'Акт № 5', sabab: '' };
    expect(qabulXatosi(f, null, '2026-06-30')).toBeNull();
    expect(qabulXatosi(f, null, '2026-06-29')).toBe('SANA_KELAJAKDA');
    expect(qabulXatosi({ ...f, sana: '' }, null, '2026-06-30')).toBe('SANA_KERAK');
    expect(qabulXatosi({ ...f, hujjat: ' ' }, null, '2026-06-30')).toBe('HUJJAT_KERAK');
    expect(qabulXatosi(f, '2026-05-01', '2026-06-30')).toBe('SABAB_KERAK');
    expect(qabulXatosi({ ...f, sabab: 'xato edi' }, '2026-05-01', '2026-06-30')).toBeNull();
    expect(qabulXatosi({ sana: '', hujjat: '', sabab: '' }, '2026-05-01', '2026-06-30', true)).toBe('SABAB_KERAK');
  });
});

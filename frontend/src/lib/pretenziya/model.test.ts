import { describe, expect, it } from 'vitest';
import { LUGAT_EN, LUGAT_RU } from '../../i18n/lugat';
import { BOSH_SHAKL, DALIL_NOMI, HOLAT_NOMI, MAVZU_NOMI, NATIJA_NOMI, QQS_NOMI, TARIX_NOMI, YONALISH_NOMI, aktTolovlari, holatNomi, manbaTekshir, rolJavobgari, royxatTekshir, shaklXatosi, shaklYuk, sukutJavobgar, tafsilTekshir, yagonaQarshi, type PretenziyaShakl } from './model';

const Q = { id: 1, shartnoma_id: 9, yonalish: 'bizdan', holat: 'ochiq', mavzu: 'sifat', tomon_nom: 'ООО Т', matn: 'x', kechikkan: true, dalil_soni: 2 };
const R = { ok: true, bugun: '2026-12-30', soni: 1, summa_korinadi: true, yozish: true, qatorlar: [Q], jami: [] };

describe('pretenziya modeli', () => {
  it('noma‘lum summa null bo‘lib qoladi, 0 ga aylanmaydi; bo‘sh satr ham', () => {
    expect(royxatTekshir(R)!.qatorlar[0]).toMatchObject({ talab: null, qabul: null, kechikkan: true, yaqin: false, dalilSoni: 2 });
    expect(royxatTekshir({ ...R, qatorlar: [{ ...Q, talab_summa: '', qabul_summa: '12.50', qabul_qqs: 'bilan' }] })!.qatorlar[0]).toMatchObject({ talab: null, talabQqs: null, qabul: 12.5, qabulQqs: 'bilan' });
    const j = royxatTekshir({ ...R, jami: [{ yonalish: 'bizga', holat: 'ochiq', soni: 2, talab_qqs_siz: null, talab_qqs_bilan: null, talab_nomalum: 2 }, { yonalish: 'bizdan', holat: 'yopildi', soni: 1, talab_qqs_siz: '100' }, { yonalish: 'bizdan', holat: 'ochiq', soni: 2, talab_qqs_siz: 5, talab_qqs_bilan: '112', qabul_qqs_bilan: 7 }] })!.jami;
    expect(j.map((x) => [x.yonalish, x.holat, x.talab, x.talabNomalum])).toEqual([['bizdan', 'ochiq', { siz: 5, bilan: 112 }, 0], ['bizdan', 'yopildi', { siz: 100, bilan: null }, 0], ['bizga', 'ochiq', { siz: null, bilan: null }, 2]]); expect(j[0].qabul).toEqual({ siz: null, bilan: 7 });
  });
  it('shakli buzuq javob qabul qilinmaydi; summa_korinadi bo‘lmasa ham', () => {
    for (const x of [null, [], {}, { ...R, bugun: null }, { ...R, qatorlar: null }, { ...R, summa_korinadi: undefined }]) expect(royxatTekshir(x)).toBeNull();
    expect(royxatTekshir({ ...R, soni: 3, qatorlar: [Q, { ...Q, holat: 'boshqa' }] })).toMatchObject({ soni: 3, kesilgan: true, qatorlar: [{ id: 1 }] });
    expect(tafsilTekshir({ pretenziya: { ...Q, versiya: 1 }, dalillar: [] })).toBeNull();
  });
  it('tarix vaqti Toshkent sanasida ko‘rinadi: UTC da 19:00 dan keyin — ertangi kun', () => {
    const d = tafsilTekshir({ pretenziya: { ...Q, versiya: 1, sana: '2026-12-30' }, dalillar: [], summa_korinadi: false, tarix: [{ id: 1, amal: 'yaratildi', yaratildi: '2026-12-30T19:05:00+00:00' }, { id: 2, amal: 'javob', yaratildi: '2026-12-30T18:55:00+00:00' }] })!;
    expect([d.p.sana, ...d.tarix.map((x) => x.yaratildi)]).toEqual(['2026-12-30', '2026-12-31', '2026-12-30']);
  });
  it('tafsil: dalil manbasi topilmasa null, bekor yozuv — amalda emas; tanilmagan tarix amali tashlanadi', () => {
    const d = tafsilTekshir({ pretenziya: { ...Q, versiya: '3', talab_summa: 0, talab_qqs: 'siz', qabul_qqs: 'boshqa' }, summa_korinadi: false, dalillar: [{ id: 1, tur: 'prostoy', manba_id: 11, malumot: { soat: '3.5', sana: '2026-12-02T00:00:00', amalda: false } }, { id: 2, tur: 'foto', manba_id: 5, malumot: null }, { id: 3, tur: 'x', manba_id: 1 }],
      tarix: [{ id: 1, amal: 'yaratildi', yaratildi: '2026-12-01T10:00:00Z' }, { id: 2, amal: 'nimadir' }] })!;
    expect(d.p).toMatchObject({ versiya: 3, talabSumma: 0, talabQqs: 'siz', qabulQqs: null }); expect(d.summaKorinadi).toBe(false); expect(d.summaYozish).toBe(false);
    expect(d.dalillar).toMatchObject([{ manbaId: 11, malumot: { soat: 3.5, sana: '2026-12-02', amalda: false } }, { tur: 'foto', malumot: null }]); expect(d.tarix).toHaveLength(1);
  });
  it('manba: ruxsatsiz tur — null, bo‘sh tur — []', () => {
    const m = manbaTekshir({ yozish: true, shartnomalar: [{ id: 9, raqam: 'T', tomonlar: [{ nom: 'Mы', biz: true }, { nom: 'Они', rol: 'Subpudratchi' }], obyektlar: [] }], azolar: [], dalillar: { prostoy: null, hujjat: [], foto: [{ id: 4 }] } })!;
    expect(m.dalillar).toMatchObject({ prostoy: null, akt: null, hujjat: [], foto: [{ id: 4, malumot: null }] });
    expect(yagonaQarshi(m.shartnomalar[0])?.nom).toBe('Они');
    expect(yagonaQarshi({ ...m.shartnomalar[0], tomonlar: [{ nom: 'a', rol: null, inn: null, biz: false }, { nom: 'b', rol: null, inn: null, biz: false }] })).toBeNull(); expect(yagonaQarshi(null)).toBeNull();
  });

  const F: PretenziyaShakl = { ...BOSH_SHAKL, mavzu: 'sifat', tomonNom: 'ООО Т', matn: 'Брак' };
  it('shakl: qoralamada sana so‘ralmaydi, kelganida shart; topshirilgandan keyin sabab shart', () => {
    const x = (p: Partial<PretenziyaShakl>, j: Parameters<typeof shaklXatosi>[2] = null) => shaklXatosi({ ...F, ...p }, '2026-12-30', j);
    expect(x({})).toBeNull(); expect(x({ mavzu: '' })).toBe('MAVZU_KERAK'); expect(x({ tomonNom: '' })).toBe('TOMON_KERAK'); expect(x({ matn: ' a ' })).toBe('MATN_KERAK');
    expect(x({ yonalish: 'bizga' })).toBe('SANA_KERAK'); expect(x({ yonalish: 'bizga', sana: '2026-12-31' })).toBe('SANA_KELAJAKDA');
    expect(x({ yonalish: 'bizga', sana: '2026-12-20', javobMuddati: '2026-12-19' })).toBe('MUDDAT_SANADAN_OLDIN'); expect(x({ yonalish: 'bizga', sana: '2026-12-20', javobMuddati: '2026-12-20' })).toBeNull();
    expect(x({ sana: '2026-12-20' }, 'ochiq')).toBe('SABAB_KERAK'); expect(x({ sana: '2026-12-20', sabab: 'xato' }, 'ochiq')).toBeNull();
  });
  it('yuk: qoralamaga sana yozilmaydi; tahrirda yo‘nalish yuborilmaydi; muddat bo‘sh — null', () => {
    expect(shaklYuk({ ...F, sana: '2026-12-01', matn: ' Брак ' }, 'Subpudratchi', null)).toMatchObject({ yonalish: 'bizdan', sana: null, javob_muddati: null, matn: 'Брак', tomon_rol: 'Subpudratchi' });
    const y = shaklYuk({ ...F, sana: '2026-12-01' }, null, 'ochiq'); expect(y.sana).toBe('2026-12-01'); expect(y).not.toHaveProperty('yonalish');
  });

  it('akt to‘lovi: sotuv summasi noma‘lum bo‘lsa holat ham noma‘lum; boshqa shartnoma kirmaydi', () => {
    const s = (shartnoma_id: number, aktlar: unknown[]) => ({ shartnoma_id, aktga_bogsiz_tolov_soni: 1, aktlar });
    const r = aktTolovlari({ yuqori: [s(9, [{ akt_id: 1, f3_qqs: 112, tolangan_aktga_qqs_bilan: 0, tolov_soni: 0 }, { akt_id: 2, f3_qqs: 112, tolangan_aktga_qqs_bilan: 50, tolov_soni: 1 }, { akt_id: 3, f3_qqs: 112, tolangan_aktga_qqs_bilan: 112, tolov_soni: 2 }, { akt_id: 4, f3_qqs: null, tolangan_aktga_qqs_bilan: 50, tolov_soni: 1 }]), s(10, [{ akt_id: 99, tolov_soni: 0 }])], quyi: [] }, 9)!;
    expect([1, 2, 3, 4].map((i) => r.akt.get(i)!.holat)).toEqual(['tolov_yoq', 'qisman', 'toliq', 'nomalum']); expect(r.akt.has(99)).toBe(false); expect(r.bogsiz).toBe(1);
    expect(aktTolovlari({ yuqori: [] }, 9)).toBeNull();
  });
  it('javobgar: roldan; o‘zimiz, tabiat, noma‘lum sukutda yo‘q; qarshi tomon pudratchi — belgilanmaydi', () => {
    expect(['Subpudratchi', 'Субподрядчик', 'Поставщик', 'Yetkazib beruvchi', 'Заказчик', 'Pudratchi', null].map(rolJavobgari)).toEqual(['subpudratchi', 'subpudratchi', 'yetkazuvchi', 'yetkazuvchi', 'buyurtmachi', null, null]);
    const bor = ['pudratchi', 'buyurtmachi', 'subpudratchi', 'tabiat', 'nomalum'] as const;
    expect(sukutJavobgar(bor, 'Subpudratchi')).toEqual(['subpudratchi']); expect(sukutJavobgar(bor, null)).toEqual(['buyurtmachi', 'subpudratchi']);
    expect(sukutJavobgar(bor, 'Bosh pudratchi')).toEqual([]); expect(sukutJavobgar(['buyurtmachi'], 'Subpudratchi')).toEqual([]);
  });
  it('dinamik nomlarning ru va en tarjimasi bor', () => {
    const nomlar = [YONALISH_NOMI, MAVZU_NOMI, HOLAT_NOMI, NATIJA_NOMI, QQS_NOMI, DALIL_NOMI, TARIX_NOMI].flatMap((o) => Object.values(o) as string[]).concat(holatNomi('ochiq', 'bizga'), holatNomi('ochiq', 'bizdan'), 'Yoki javob muddati (aniq sana)');
    expect(nomlar.filter((k) => !LUGAT_RU[k] || !LUGAT_EN[k])).toEqual([]);
  });
});

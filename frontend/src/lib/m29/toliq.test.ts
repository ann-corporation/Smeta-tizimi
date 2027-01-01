/** M-29 to'liqligi: noma'lum fakt, akt bo'yicha norma, eski versiya, tuzatish, sabab, balans, sinonim/birlik. Kutilgan sonlar qo'lda hisoblangan; ma'lumot sintetik. */
import { describe, expect, it } from 'vitest';
import { hujjatTekshir } from '../hujjat-yozuvchi';
import { m29DiqqatXaritasi, m29PulKesim } from '../m29-korinish';
import { m29Hujjat, m29SababMatni } from './export';
import { m29Hisobla, type M29F2Qator, type M29Kirish, type M29Natija, type M29SkladQator, type M29SmetaQator } from './index';

const bl = (id: number, hajm: number, nom = `ИШ ${id}`): M29SmetaQator => ({ id, ota_id: null, tur: 'bl', kod: `Е${id}-1`, nom, birlik: 'М3', hajm, narx: null, kat: null });
const mat = (id: number, ota: number, nom: string, x: Partial<M29SmetaQator> = {}): M29SmetaQator => ({ id, ota_id: ota, tur: 'mat', kod: `С${id}-1`, nom, birlik: 'Т', hajm: 20, narx: 100, norma: 2, kat: 'МАТ', ...x });
const f2 = (qator_id: number, oy: string, hajm: number, akt_id?: number, akt_holat = 'tasdiqlangan'): M29F2Qator => ({ qator_id, oy: `${oy}-01`, hajm, akt_holat, akt_id });
const sk = (tur: 'prixod' | 'rasxod', sana: string, nomi: string, obyomi: number, birligi = 'Т'): M29SkladQator => ({ operatsiya: tur, sana, nomi, birligi, obyomi });
const topM = (n: M29Natija, nom: string) => n.guruhlar.flatMap((g) => g.materiallar).find((m) => m.nom === nom)!;
const turlar = (n: M29Natija) => n.diqqat.map((d) => d.tur);
const SMETA = [bl(1, 10), mat(2, 1, 'ЦЕМЕНТ')];

describe('1. fakt faqat chiqim yozilgan bo‘lsa ma’lum', () => {
  it('kirim bor, chiqim umuman yo‘q — tejash emas, noma’lum; kirim va qoldiq ma’lum', () => {
    const n = m29Hisobla({ smeta: SMETA, f2: [f2(1, '2026-09', 5, 7)], sklad: [sk('prixod', '2026-09-02', 'ЦЕМЕНТ', 30)] }, '2026-09');
    const m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaJami: 10, faktOy: null, faktJami: null, farqOy: null, farqJami: null, farqSummaJami: null, kirimJami: 30, skladQoldiq: 30 });
    expect(n.jami.tejashSumma).toBe(0); // avval 10 × 100 = 1000 soxta tejash edi
    expect(n.diqqat.find((d) => d.tur === 'SKLAD_KIRITILMAGAN')?.sabab).toMatch(/поступило 30/);
  });
  it('oy normasi bor, shu oyda chiqim yozuvi yo‘q — oy fakti noma’lum; boshidan beri — yozilgani, «yakuniy emas» deb aytiladi', () => {
    const n = m29Hisobla({ smeta: SMETA, f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-09', 3, 8)], sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 11)] }, '2026-09');
    const m = topM(n, 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: 6, faktOy: null, farqOy: null, normaJami: 16, faktJami: 11, farqJami: -5, chiqimsizOylar: ['2026-09'] });
    const d = n.diqqat.find((x) => x.tur === 'OY_CHIQIMI_YOQ')!;
    expect(d.sabab).toMatch(/сентябрь 2026/); expect(d.sabab).toMatch(/экономия .* не окончательная/);
    expect(m29DiqqatXaritasi(n).get(m.kalit)?.map((x) => x.tur)).toContain('OY_CHIQIMI_YOQ');
  });
  it('oy normasi 0 — oy fakti 0 (ma’lum); oldingi oy chiqimsiz va tejash ko‘rinsa — u ham aytiladi', () => {
    const k: M29Kirish = { smeta: SMETA, f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-07', 2, 6)], sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 11)] };
    const n = m29Hisobla(k, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ normaOy: 0, faktOy: 0, farqOy: 0, farqJami: -3, chiqimsizOylar: ['2026-07'] });
    expect(n.diqqat.find((x) => x.tur === 'OY_CHIQIMI_YOQ')?.sabab).toMatch(/июль 2026/);
  });
  it('norma noma’lum ish bajarilgan — chala norma ustidan «ortiqcha» chiqmaydi', () => {
    const smeta = [bl(1, 10), mat(2, 1, 'ЦЕМЕНТ'), { ...bl(3, 0), hajm: null }, mat(4, 3, 'ЦЕМЕНТ', { norma: null, hajm: null })];
    const n = m29Hisobla({ smeta, f2: [f2(1, '2026-09', 5, 7), f2(3, '2026-09', 4, 7)], sklad: [sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 14)] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ normaJami: null, normaMalumJami: 10, faktJami: 14, farqJami: null, farqOy: null });
    expect(turlar(n)).toContain('NORMA_YOQ'); expect(turlar(n)).not.toContain('PERERASXOD');
  });
});

describe('3. resurs yoki ish — har akt bo‘yicha alohida', () => {
  // 7-akt: faqat ish 5 (norma 2 → 10). 8-akt: ish 3 va resursning o'zi 7.
  const F = [f2(1, '2026-08', 5, 7), f2(1, '2026-09', 3, 8), f2(2, '2026-09', 7, 8)];
  it('ikki akt qo‘shiladi: 10 + 7 = 17 (avval 7 edi)', () => {
    const m = topM(m29Hisobla({ smeta: SMETA, f2: F, sklad: [] }, '2026-09'), 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaOy: 7, normaJami: 17 });
    expect(m.ishlar).toHaveLength(1);
    expect(m.ishlar[0]).toMatchObject({ toGridan: true, hajmOy: 3, hajmJami: 8 });
  });
  it('avgust hisoboti sentabr aktidan o‘zgarmaydi', () => {
    const faqatAvgust = m29Hisobla({ smeta: SMETA, f2: F.slice(0, 1), sklad: [] }, '2026-08');
    expect(m29Hisobla({ smeta: SMETA, f2: F, sklad: [] }, '2026-08')).toEqual(faqatAvgust);
    expect(topM(faqatAvgust, 'ЦЕМЕНТ').normaJami).toBe(10); // avval 0 bo'lib qolardi
  });
  it('bir oyda ikki akt ham aralashmaydi; akt_id yo‘q bo‘lsa — oy bo‘yicha', () => {
    const ikki = [f2(1, '2026-09', 5, 7), f2(1, '2026-09', 3, 8), f2(2, '2026-09', 7, 8)];
    expect(topM(m29Hisobla({ smeta: SMETA, f2: ikki, sklad: [] }, '2026-09'), 'ЦЕМЕНТ').normaOy).toBe(17);
    const idsiz = ikki.map((x) => ({ ...x, akt_id: undefined }));
    expect(topM(m29Hisobla({ smeta: SMETA, f2: idsiz, sklad: [] }, '2026-09'), 'ЦЕМЕНТ').normaOy).toBe(7);
  });
});

describe('4. tuzatish (minus) qatorlari yo‘qolmaydi', () => {
  it('oldingi akt to‘liq storno: boshidan 0, oy normasi −10 ko‘rinadi', () => {
    const n = m29Hisobla({ smeta: SMETA, f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-09', -5, 8)], sklad: [] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ normaOy: -10, normaJami: 0 });
  });
  it('bir ishdagi minus boshqa ish normasini kamaytiradi (jami to‘g‘ri)', () => {
    const smeta = [...SMETA, bl(3, 10), mat(4, 3, 'ЦЕМЕНТ')];
    const n = m29Hisobla({ smeta, f2: [f2(1, '2026-09', 5, 7), f2(3, '2026-09', -1, 7)], sklad: [sk('rasxod', '2026-09-03', 'ЦЕМЕНТ', 9)] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ normaOy: 8, normaJami: 8, farqJami: 1 }); // avval norma 10, farq −1
  });
});

describe('2. almashtirilgan smeta versiyasidagi F-2', () => {
  const tarix = [bl(101, 10, 'ЭСКИ ИШ'), mat(102, 101, 'ЦЕМЕНТ', { narx: 900, hajm: 500 }), mat(103, 101, 'ЭСКИ МАТЕРИАЛ', { narx: 70, norma: 1 })];
  const k: M29Kirish = { smeta: SMETA, tarix, f2: [f2(101, '2026-08', 4, 5), f2(1, '2026-09', 5, 7)], sklad: [sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 20)] };
  it('norma qo‘shiladi, smeta hajmi va narxi — faqat joriy smetadan', () => {
    const m = topM(m29Hisobla(k, '2026-09'), 'ЦЕМЕНТ');
    expect(m).toMatchObject({ normaJami: 18, normaOy: 10, smetaHajm: 20, narx: 100, narxlarFarqli: false, farqJami: 2, farqSummaJami: 200 }); // 4×2 + 5×2
  });
  it('joriy smetada yo‘q material — eski narxi bilan, smeta hajmi 0', () => {
    expect(topM(m29Hisobla(k, '2026-09'), 'ЭСКИ МАТЕРИАЛ')).toMatchObject({ normaJami: 4, smetaHajm: 0, narx: 70 });
  });
  it('tarix o‘qilmagan bo‘lsa — jim tashlanmaydi, diqqatda aytiladi', () => {
    const n = m29Hisobla({ ...k, tarix: undefined }, '2026-09');
    expect(n.diqqat.find((d) => d.tur === 'F2_QATOR_YOQ')?.nom).toBe('Строк Ф-2: 1');
    expect(turlar(m29Hisobla(k, '2026-09'))).not.toContain('F2_QATOR_YOQ');
  });
});

describe('7. og‘ish sababi', () => {
  const asos: M29Kirish = { smeta: SMETA, f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-09', 5, 8)], sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 13), sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 12)] };
  const s = (manba: 'pto' | 'omborchi', davr: string, sabab: string, sana = `${davr}-25`) => ({ manba, davr, sana, nomi: 'Цемент', birligi: 'т', sabab });
  it('PTO sababi omborchinikidan ustun; shu oyniki', () => {
    const m = topM(m29Hisobla({ ...asos, sabablar: [s('omborchi', '2026-09', 'yo‘qoldi'), s('pto', '2026-09', 'qayta quyildi'), s('pto', '2026-08', 'eski')] }, '2026-09'), 'ЦЕМЕНТ');
    expect(m.sabab).toEqual({ matn: 'qayta quyildi', manba: 'pto', sana: '2026-09-25' });
  });
  it('PTO yozmagan — omborchiniki', () => {
    expect(topM(m29Hisobla({ ...asos, sabablar: [s('omborchi', '2026-09', 'yo‘qoldi')] }, '2026-09'), 'ЦЕМЕНТ').sabab?.manba).toBe('omborchi');
  });
  it('shu oyda ortiqcha, sabab faqat eski yoki keyingi oyda — «sabab yozilmagan»', () => {
    const n = m29Hisobla({ ...asos, sabablar: [s('pto', '2026-08', 'eski'), s('pto', '2026-10', 'keyingi')] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').sabab).toBeNull(); expect(turlar(n)).toContain('SABAB_YOQ');
  });
  it('shu oy normada, boshidan beri ortiqcha — oldingi oy sababi yetarli', () => {
    const n = m29Hisobla({ ...asos, sklad: [sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 13), sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 10)], sabablar: [s('pto', '2026-08', 'eski')] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').sabab?.matn).toBe('eski'); expect(turlar(n)).not.toContain('SABAB_YOQ');
  });
  it('oyi yozilmagan eski yozuv (sana bo‘yicha): oyi aniq yozuvdan keyin turadi va belgilanadi', () => {
    const eski = { ...s('omborchi', '2026-09', 'eski yozuv', '2026-09-30'), sanaBoyicha: true };
    const n = m29Hisobla({ ...asos, sabablar: [eski] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').sabab).toEqual({ matn: 'eski yozuv', manba: 'omborchi', sana: '2026-09-30', sanaBoyicha: true });
    expect(m29SababMatni(topM(n, 'ЦЕМЕНТ').sabab!)).toBe('eski yozuv (кладовщик, 30.09.2026, месяц — по дате записи)');
    expect(topM(m29Hisobla({ ...asos, sabablar: [eski, s('omborchi', '2026-09', 'oyi aniq', '2026-09-02')] }, '2026-09'), 'ЦЕМЕНТ').sabab).toEqual({ matn: 'oyi aniq', manba: 'omborchi', sana: '2026-09-02' });
  });
  it('sabablar o‘qilmagan — «yozilmagan» deb da’vo qilinmaydi', () => {
    const n = m29Hisobla(asos, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').sabab).toBeUndefined(); expect(turlar(n)).not.toContain('SABAB_YOQ');
  });
});

describe('8. oy balansi', () => {
  const k: M29Kirish = {
    smeta: SMETA, f2: [f2(1, '2026-09', 5, 7)],
    sklad: [sk('prixod', '2026-08-01', 'ЦЕМЕНТ', 50), sk('rasxod', '2026-08-10', 'ЦЕМЕНТ', 12.5), sk('prixod', '2026-09-05', 'ЦЕМЕНТ', 8.2), sk('rasxod', '2026-09-10', 'ЦЕМЕНТ', 9.1), sk('prixod', '2026-10-01', 'ЦЕМЕНТ', 1000)],
    kochirish: [
      { sana: '2026-08-15', tomon: 'chiqim', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 5 },
      { sana: '2026-09-15', tomon: 'kirim', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 3.3 },
      { sana: '2026-09-16', tomon: 'chiqim', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 0.4 },
    ],
  };
  it('boshi + kirim + keldi − chiqim − berildi = oxiri; ko‘chirish «haqiqiy sarf» emas', () => {
    const m = topM(m29Hisobla(k, '2026-09'), 'ЦЕМЕНТ'), b = m.balans!;
    expect(b).toEqual({ boshi: 32.5, kirim: 8.2, kochKirim: 3.3, chiqim: 9.1, kochChiqim: 0.4, oxiri: 34.5 }); // 50−12.5−5; 32.5+8.2+3.3−9.1−0.4
    expect(m.skladQoldiq).toBe(34.5); expect(m.faktOy).toBe(9.1); expect(m.faktJami).toBe(21.6);
  });
  it('har oyning oxiri — keyingi oyning boshi', () => {
    const b = (oy: string) => topM(m29Hisobla(k, oy), 'ЦЕМЕНТ').balans!;
    expect(b('2026-08').oxiri).toBe(b('2026-09').boshi); expect(b('2026-09').oxiri).toBe(b('2026-10').boshi);
    expect(b('2026-10').oxiri).toBe(1034.5);
  });
  it('ko‘chirish o‘qilmagan — null (0 emas)', () => {
    expect(topM(m29Hisobla({ ...k, kochirish: null }, '2026-09'), 'ЦЕМЕНТ').balans).toMatchObject({ kochKirim: null, kochChiqim: null, oxiri: 36.6 }); // 37.5+8.2−9.1
  });
});

describe('9. tasdiqlangan nom va aniq birlik nisbati', () => {
  const F = [f2(1, '2026-09', 5, 7)];
  it('kg ↔ t: 9 500 kg = 9,5 t', () => {
    const n = m29Hisobla({ smeta: SMETA, f2: F, sklad: [sk('prixod', '2026-09-01', 'Цемент', 12000, 'кг'), sk('rasxod', '2026-09-10', 'Цемент', 9500, 'кг')] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ')).toMatchObject({ faktJami: 9.5, kirimJami: 12, farqJami: -0.5, skladQoldiq: 2.5 });
    expect(n.smetadaYoq).toEqual([]);
    expect(topM(n, 'ЦЕМЕНТ').omborNomlari).toEqual([{ nomi: 'Цемент', birligi: 'кг', koef: 0.001, qoldiq: 2500 }]);
  });
  it('tasdiqlangan sinonim — bog‘lanadi; tasdiqlanmagan o‘xshash nom — yo‘q', () => {
    const k: M29Kirish = { smeta: SMETA, f2: F, sklad: [sk('rasxod', '2026-09-10', 'ПЦ 400 Д20', 11)] };
    expect(topM(m29Hisobla(k, '2026-09'), 'ЦЕМЕНТ').faktJami).toBeNull();
    const n = m29Hisobla({ ...k, sinonimlar: [{ alias: 'ПЦ 400 Д20', kanonik: 'ЦЕМЕНТ' }] }, '2026-09');
    expect(topM(n, 'ЦЕМЕНТ').faktJami).toBe(11); expect(turlar(n)).not.toContain('SMETADA_YOQ');
  });
  it('bir nechta smeta materiali mos — taxmin qilinmaydi, nomzodlar aytiladi', () => {
    const smeta = [bl(1, 10), mat(2, 1, 'ЦЕМЕНТ М400'), mat(3, 1, 'ЦЕМЕНТ М500')];
    const n = m29Hisobla({ smeta, f2: F, sklad: [sk('rasxod', '2026-09-10', 'ПЦ', 4)], sinonimlar: [{ alias: 'ПЦ', kanonik: 'ЦЕМЕНТ М400' }, { alias: 'ПЦ', kanonik: 'ЦЕМЕНТ М500' }] }, '2026-09');
    expect(n.smetadaYoq.map((x) => x.nomi)).toEqual(['ПЦ']);
    expect(n.diqqat.find((d) => d.tur === 'SMETADA_YOQ')?.sabab).toMatch(/ЦЕМЕНТ М400.*ЦЕМЕНТ М500/);
  });
  it('nisbati aniq bo‘lmagan birlik (рулон → м2) — bog‘lanmaydi', () => {
    const n = m29Hisobla({ smeta: [bl(1, 10), mat(2, 1, 'РУБЕРОИД', { birlik: 'М2' })], f2: F, sklad: [sk('rasxod', '2026-09-10', 'РУБЕРОИД', 3, 'рулон')] }, '2026-09');
    expect(topM(n, 'РУБЕРОИД').faktJami).toBeNull(); expect(n.smetadaYoq).toHaveLength(1);
  });
});

describe('oy puli', () => {
  it('shu oyning tejash/ortiqchasi alohida; kesim yig‘indisi bilan teng', () => {
    const smeta = [...SMETA, mat(3, 1, 'ПЕСОК', { norma: 1, narx: 10 })];
    const n = m29Hisobla({ smeta, f2: [f2(1, '2026-08', 5, 7), f2(1, '2026-09', 3, 8)], sklad: [
      sk('rasxod', '2026-08-20', 'ЦЕМЕНТ', 20), sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 5), sk('rasxod', '2026-09-20', 'ПЕСОК', 4)] }, '2026-09');
    expect(n.jami).toMatchObject({ tejashOy: 100, ortiqchaOy: 10, ortiqchaSumma: 900, tejashSumma: 40 }); // oy: 5−6=−1×100; 4−3=1×10; jami: 25−16=9×100, 4−8=−4×10
    expect(m29PulKesim(n, 'tejash', 'oy').summalar.МАТ).toBe(100);
  });
});

describe('Excel', () => {
  const smeta = [...SMETA, mat(3, 1, 'ПЕСОК', { norma: 1, narx: 10, birlik: 'М3' })];
  const k: M29Kirish = {
    smeta, f2: [f2(1, '2026-09', 5, 7)], sklad: [sk('prixod', '2026-08-01', 'ЦЕМЕНТ', 40), sk('rasxod', '2026-09-20', 'ЦЕМЕНТ', 13)],
    kochirish: [{ sana: '2026-09-15', tomon: 'kirim', nomi: 'ЦЕМЕНТ', birligi: 'Т', miqdor: 3 }],
    sabablar: [{ manba: 'pto', davr: '2026-09', sana: '2026-09-28', nomi: 'ЦЕМЕНТ', birligi: 'Т', sabab: 'Опалубка залита повторно' }],
  };
  const oqi = (kirish: M29Kirish, davr = '2026-09') => {
    const t = hujjatTekshir(m29Hujjat(m29Hisobla(kirish, davr), { obyektNom: 'Obj' }).bytes, { ruxsat: [/^Obj$/] });
    const v = t.varaqlar[0], qator = (nom: string) => v.kataklar.find((x) => x.matn === nom)!.ref.replace(/^[A-Z]+/, '');
    return { t, v, qator, ustun: (s: string, i = 0) => v.kataklar.filter((x) => x.matn === s)[i]?.ref.replace(/\d+$/, ''), kat: (c: string, r: string) => v.kataklar.find((x) => x.ref === c + r) };
  };
  it('sabab va oy balansi ustunlari; qoldiq formulasi = boshi + kirim + keldi − chiqim − berildi', () => {
    const { t, qator, ustun, kat } = oqi(k);
    const r = qator('ЦЕМЕНТ');
    expect(kat(ustun('Причина отклонения')!, r)?.matn).toBe('ОПАЛУБКА ЗАЛИТА ПОВТОРНО (ПТО, 28.09.2026)');
    const [bo, ki, ke, ch, be, ox] = ['Остаток на начало месяца', 'Поступило', 'Получено с других объектов', 'Списано', 'Передано на другие объекты', 'Остаток на конец месяца'].map((s) => ustun(s)!);
    expect([bo, ki, ke, ch, be].map((c) => Number(kat(c, r)?.v))).toEqual([40, 0, 3, 13, 0]);
    expect(kat(ox, r)?.f).toBe(`${bo}${r}+${ki}${r}+${ke}${r}-${ch}${r}-${be}${r}`);
    expect(Number(kat(ox, r)?.v)).toBe(30);
    expect(t.keshsizFormulalar).toEqual([]); expect(t.dollarFormulalar).toEqual([]);
    // Песок: chiqim yozilmagan — fakt, sabab va balans bo'sh.
    const p = qator('ПЕСОК');
    for (const c of [bo, ki, ch, ox, ustun('Фактически')!]) expect(kat(c, p)?.v ?? null).toBeNull();
  });
  it('ko‘chirish bo‘lmasa ustunlari chiqmaydi; sabab o‘qilmagan bo‘lsa hujjatda aytiladi', () => {
    const { t, ustun } = oqi({ ...k, kochirish: null, sabablar: null });
    expect(ustun('Получено с других объектов')).toBeUndefined();
    expect(t.matnlar.join('|')).toMatch(/Причины отклонений не прочитаны/); expect(t.matnlar.join('|')).toMatch(/Перемещения между объектами не прочитаны/);
  });
  it('5. 250 dan ko‘p material: guruh yig‘indisi Excel chegarasidan (255 argument) oshmaydi', () => {
    const N = 300;
    const kop = Array.from({ length: N }, (_, i) => mat(1000 + i, 1, `МАТЕРИАЛ ${1000 + i}`, { norma: 1, narx: 1 }));
    const { v } = oqi({ smeta: [bl(1, 10), ...kop], f2: [f2(1, '2026-09', 1, 7)], sklad: kop.map((m) => sk('rasxod', '2026-09-10', m.nom!, 3)) });
    const r = v.kataklar.find((x) => x.matn?.startsWith('ИТОГО ПО ГРУППЕ'))!.ref.replace(/^[A-Z]+/, '');
    const jami = v.kataklar.find((x) => x.ref.replace(/^[A-Z]+/, '') === r && x.f)!;
    expect(Number(jami.v)).toBe(600); // 300 × (3 − 1) × 1
    for (const ichki of jami.f!.match(/SUM\([^()]*\)/g)!) expect(ichki.split(',').length).toBeLessThanOrEqual(250);
  });
});

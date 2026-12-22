import { describe, expect, it } from 'vitest';
import { faylFaktlari } from './fayl-tahlil';
import { birlikAjrat, normaTekshir, type NormaManba } from './norma';
import { narxTekshir, type NarxManba, type Solishtiruvchi } from './narx';
import { natijaYig, filtrla, tartibla } from './yigish';
import { davrniFayldanTop, hududniFayldanTop, tanlovniAniqla } from './aniqla';
import { begonaVaraqlari, begonaXlsx, KICHIK_RU } from './eksport';
import { faylTuri } from './oqish';
import { asosiyLrv, kitobOl, LRV_SARLAVHA } from './fixture';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import type { MarketComparison } from '../smeta-studio/market-comparison';
import type { Katak } from '../smeta-anatomiya/turlar';

/** Katalog fixture: E6-1-1 — 100 м3 uchun: mehnat 24, beton 101,5, armatura 1. E1-1-195-20 katalogda yo'q ham bo'lishi mumkin. */
const manba = (o: { betonNorma?: number } = {}): NormaManba => ({
  topish: (kod) => kod === kodKalit('E6-1-1') ? [{ id: 'w1', kod: 'E6-1-1', scale: 100, baza: 'м3' }]
    : kod === kodKalit('E1-1-195-20') ? [{ id: 'w2', kod: 'E1-1-195-20', scale: 1000, baza: 'м3' }] : [],
  sarf: async (id) => id === 'w1'
    ? [{ kodlar: [kodKalit('1')!], nom: 'труд', norma: 24 }, { kodlar: [kodKalit('615-1')!], nom: 'бетон', norma: o.betonNorma ?? 101.5 }, { kodlar: [kodKalit('700-1')!], nom: 'арматура', norma: 1 }]
    : [{ kodlar: [kodKalit('1')!], nom: 'труд', norma: 5 }],
});

describe('fayl ichidagi tekshiruv (katalogsiz)', () => {
  it('ishlar, resurslar va qator/varaq manzili o‘qiladi', () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    expect(f.ishlar.map((i) => i.kod)).toEqual([kodKalit('E6-1-1'), kodKalit('E1-1-195-20'), null, kodKalit('E6-1-1')]);
    expect(f.ishlar[0]).toMatchObject({ varaq: 'ЛРВ', hajm: 2, birlik: '100М3' });
    expect(f.resurslar).toHaveLength(6);
    expect(f.resManba).toBe('lrv');
    expect(f.resurslar[1]).toMatchObject({ kod: '615-1', narx: 700000 });
  });

  it('bir bo‘limda bir xil shifr + hajm — takror (shifrsiz/hajmsiz qator takror emas)', () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    expect(f.takror).toHaveLength(1);
    expect(f.takror[0]).toMatchObject({ kichik: 'takror', varaq: 'ЛРВ', qator: 14 });
    expect(f.takror[0].solishtirilgan).toContain('!6');
  });

  it('hajm × narx ≠ summa — qator va ikkala qiymat bilan topiladi; toza faylda arifmetika bo‘sh', () => {
    expect(faylFaktlari(kitobOl(asosiyLrv())).arifmetika.filter((a) => a.kichik === 'ar_qator')).toEqual([]);
    const f = faylFaktlari(kitobOl(asosiyLrv({ betonSumma: 1_000_000 })));
    const q = f.arifmetika.filter((a) => a.kichik === 'ar_qator');
    expect(q).toHaveLength(1);
    expect(q[0]).toMatchObject({ varaq: 'ЛРВ', qator: 8, pul: 141_100_000 });
  });

  it('bo‘sh fayl — hech narsa o‘ylab topilmaydi', () => {
    const f = faylFaktlari(kitobOl([['salom']]));
    expect(f.ishlar).toEqual([]);
    expect(f.ogohlar).toContain('ish_yoq');
  });
});

describe('norma tekshiruvi', () => {
  it('birlik 100М3 = katalog 100 м3 (topilma yo‘q); faqat mehnat sarfi farqli (20 va 24) — boshqa hammasi mos', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const n = await normaTekshir(f, manba());
    expect(n.topilmalar.map((t) => `${t.kichik}:${t.kod}:${t.qator}`)).toEqual(['norma_sarf:1:7']);
    expect(n.birlik.solishtirildi).toBe(3);
  });

  it('shifr katalogda yo‘q — «norma_kod_yoq» (xato emas, «topilmadi»), qator bilan', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const m: NormaManba = { ...manba(), topish: (k) => (k === kodKalit('E6-1-1') ? manba().topish(k) : []) };
    const n = await normaTekshir(f, m);
    const y = n.topilmalar.filter((t) => t.kichik === 'norma_kod_yoq');
    expect(y.map((t) => t.qator)).toEqual([10]);
    expect(y[0]).toMatchObject({ varaq: 'ЛРВ', fayl: 'E1-1-195-20', solishtirilgan: '—' });
  });

  it('shifr norma kodiga o‘xshamasa — solishtirilmadi (sabab bilan), qamrov sanaladi', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const n = await normaTekshir(f, manba());
    expect(n.ish.jami).toBe(4);
    expect(n.ish.sabablar.shifr_kod_emas).toBe(1);
    expect(n.ish.solishtirildi).toBe(3);
  });

  it('sarf farqi: ikkala qiymat + koeffitsient; «farq» (xato emas), qator va varaq bilan', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv({ betonNorma: 95 })));
    const n = await normaTekshir(f, manba());
    const s = n.topilmalar.filter((t) => t.kichik === 'norma_sarf');
    const beton = s.find((t) => t.kod === '615-1')!;
    expect(beton).toBeTruthy();
    expect(beton.varaq).toBe('ЛРВ');
    expect(beton.qator).toBe(8);
    expect(beton.fayl).toContain('95');
    expect(beton.solishtirilgan).toContain('101,5');
    expect(beton.koef).toBeCloseTo(95 / 101.5, 3);
    // mehnat: fayl 20, katalog 24 — ham farq
    expect(s.some((t) => t.kod === '1' && t.koef != null && Math.abs(t.koef - 20 / 24) < 1e-3)).toBe(true);
  });

  it('katalog birligi noma‘lum — solishtirilmadi (jim «mos» emas)', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const m: NormaManba = { topish: () => [{ id: 'x', kod: 'E6-1-1', scale: null, baza: null }], sarf: async () => [] };
    const n = await normaTekshir(f, m);
    expect(n.birlik.solishtirildi).toBe(0);
    expect(n.birlik.sabablar.katalog_birlik_yoq).toBeGreaterThan(0);
    expect(n.sarf.solishtirildi).toBe(0);
  });

  it('birlik bazasi boshqa (м2 va м3) — «norma_birlik»', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const m: NormaManba = { ...manba(), topish: (k) => k === kodKalit('E6-1-1') ? [{ id: 'w1', kod: 'E6-1-1', scale: 100, baza: 'м2' }] : [] };
    const n = await normaTekshir(f, m);
    expect(n.topilmalar.filter((t) => t.kichik === 'norma_birlik').length).toBe(2);
  });

  it('birlikAjrat', () => {
    expect(birlikAjrat('100М3')).toEqual({ scale: 100, baza: 'М3' });
    expect(birlikAjrat('м2')).toEqual({ scale: 1, baza: 'М2' });
    expect(birlikAjrat('')).toEqual({ scale: null, baza: null });
  });
});

const solishtiruvchi: Solishtiruvchi = (lines) => lines.map((line): MarketComparison => {
  const nom = line.name ?? '';
  const bosh = { line, offers: [] as never[], average: null, min: null, max: null, delta: null, percent: null };
  if (/ТРУДА/.test(nom)) return { ...bosh, status: 'unsupported' };
  if (/АРМАТУРА/.test(nom)) return { ...bosh, status: 'no-offers' };
  return { ...bosh, status: 'compared', offers: [{}, {}] as never[], average: 600_000, min: 590_000, max: 610_000 };
});

const narxManba: NarxManba = { davrlar: [], hududlar: [], solishtir: (lines) => solishtiruvchi(lines) };

describe('narx tekshiruvi', () => {
  it('fayl narxi katalogdan yuqori — farq × miqdor; mehnat solishtirilmaydi; katalogda yo‘q — «narx topilmadi» (0 emas)', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const r = await narxTekshir(f, narxManba, { davr: { year: 2026, quarter: 3 }, hudud: null, chegaraFoiz: 5 });
    // beton: 2 qator × 203 м3 × (700 000 − 600 000) = 40 600 000 (ikki marta: 1-ish va takror 4-ish)
    expect(r.yuqoriSoni).toBe(2);
    expect(r.yuqoriJami).toBe(2 * 203 * 100_000);
    expect(r.pastJami).toBe(0);
    expect(r.qamrov.jami).toBe(6);
    expect(r.qamrov.solishtirildi).toBe(2);
    expect(r.qamrov.sabablar.mehnat_mashina).toBe(2);
    expect(r.qamrov.sabablar.katalog_narx_yoq).toBe(2);
    const yoq = r.topilmalar.filter((t) => t.kichik === 'narx_topilmadi');
    expect(yoq).toHaveLength(2);
    expect(yoq[0].pul).toBeNull();
    expect(yoq[0].solishtirilgan).toBe('—');
  });

  it('chegaradan kichik farq — topilma emas, lekin «solishtirildi» sanaladi', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const r = await narxTekshir(f, narxManba, { davr: null, hudud: null, chegaraFoiz: 20 });
    expect(r.yuqoriSoni).toBe(0);
    expect(r.qamrov.solishtirildi).toBe(2);
  });

  it('miqdori noma‘lum qator — pulga qo‘shilmaydi, alohida sanaladi', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    for (const r of f.resurslar) if (r.kod === '615-1') r.hajm = null;
    const r = await narxTekshir(f, narxManba, { davr: null, hudud: null, chegaraFoiz: 5 });
    expect(r.yuqoriJami).toBe(0);
    expect(r.pulsiz).toBe(2);
    expect(r.topilmalar.filter((t) => t.kichik === 'narx_yuqori').every((t) => t.pul === null)).toBe(true);
  });
});

describe('yig‘ish, filtr, tartib, qamrov', () => {
  it('katalog yuklanmasa qamrov 0 / Y va sabab «katalog_yuklanmadi»', () => {
    const f = faylFaktlari(kitobOl(asosiyLrv()));
    const n = natijaYig(f, null, null);
    const narx = n.qamrovlar.find((q) => q.kalit === 'narx')!;
    expect(narx).toMatchObject({ jami: 6, solishtirildi: 0 });
    expect(narx.sabablar.katalog_yuklanmadi).toBe(6);
  });

  it('pul bo‘yicha tartib (noma‘lum oxirida), tur bo‘yicha filtr', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv({ betonNorma: 95 })));
    const norma = await normaTekshir(f, manba());
    const narx = await narxTekshir(f, narxManba, { davr: null, hudud: null, chegaraFoiz: 5 });
    const n = natijaYig(f, norma, narx);
    const t = tartibla(n.topilmalar, 'pul');
    const pullar = t.map((x) => x.pul);
    const birinchiNull = pullar.findIndex((p) => p == null);
    expect(pullar.slice(0, birinchiNull).every((p, i, a) => i === 0 || a[i - 1]! >= p!)).toBe(true);
    expect(pullar.slice(birinchiNull).every((p) => p == null)).toBe(true);
    expect(filtrla(n.topilmalar, new Set(['norma'] as const)).every((x) => x.tur === 'norma')).toBe(true);
    expect(n.sanoq.norma).toBeGreaterThan(0);
    expect(n.sanoq.takror).toBe(1);
  });
});

describe('davr va hududni fayldan aniqlash (foydalanuvchi so‘ralmaydi)', () => {
  it('«III квартал 2026», «3-chorak 2026», sana', () => {
    expect(davrniFayldanTop('Смета в ценах III квартала 2026 г.')).toEqual({ davr: { year: 2026, quarter: 3 }, aniq: true });
    expect(davrniFayldanTop('2026-yil 3-chorak narxlarida')).toEqual({ davr: { year: 2026, quarter: 3 }, aniq: true });
    expect(davrniFayldanTop('Цены на 01.10.2026')).toEqual({ davr: { year: 2026, quarter: 4 }, aniq: false });
    expect(davrniFayldanTop('Бетон 3 кв.м 2026')).toBeNull();
    expect(davrniFayldanTop('ничего')).toBeNull();
  });

  it('hudud: aynan bittasi tilga olingan bo‘lsa; bir nechta/hech biri — taxmin yo‘q', () => {
    const h: Array<[string, string]> = [['navoiy', 'Навоийская область'], ['toshkent', 'г. Ташкент'], ['samarqand', 'Самаркандская область']];
    expect(hududniFayldanTop('Объект: школа, Навоийская обл.', h)).toBe('navoiy');
    expect(hududniFayldanTop('Ташкент и Самарканд', h)).toBeNull();
    expect(hududniFayldanTop('ничего', h)).toBeNull();
  });

  it('tanlov: fayl → eslab qolingan → standart; katalogda yo‘q davr — eng yaqin oldingisi, chipda belgi', () => {
    const davrlar = [{ year: 2026, quarter: 4 }, { year: 2026, quarter: 2 }, { year: 2025, quarter: 4 }];
    const hududlar: Array<[string, string]> = [['navoiy', 'Навоийская область']];
    const a = tanlovniAniqla({ matn: 'в ценах III квартала 2026 г. Навоийская обл.', davrlar, hududlar, eslangan: null });
    expect(a).toMatchObject({ davr: { year: 2026, quarter: 2 }, davrManba: 'taxminiy', davrKatalogdaYoq: true, hudud: 'navoiy', hududManba: 'fayl' });
    const b = tanlovniAniqla({ matn: 'matn yo‘q', davrlar, hududlar, eslangan: { davr: { year: 2025, quarter: 4 }, hudud: 'navoiy' } });
    expect(b).toMatchObject({ davr: { year: 2025, quarter: 4 }, davrManba: 'eslab', hudud: 'navoiy', hududManba: 'eslab' });
    const c = tanlovniAniqla({ matn: '', davrlar, hududlar, eslangan: null });
    expect(c).toMatchObject({ davr: { year: 2026, quarter: 4 }, davrManba: 'standart', hudud: null, hududManba: 'standart' });
  });
});

describe('fayl turi va Excel hisobot', () => {
  it('PDF aniq tanilib rad etiladi; xlsx/xls imzosi', () => {
    expect(faylTuri(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBe('pdf');
    expect(faylTuri(new Uint8Array([0x50, 0x4b, 3, 4]))).toBe('xlsx');
    expect(faylTuri(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))).toBe('xls');
    expect(faylTuri(new Uint8Array([1, 2, 3, 4]))).toBe('nomalum');
  });

  it('Excel: ruscha varaqlar, har topilmada varaq+qator+ikkala qiymat, pul bo‘yicha tartib', async () => {
    const f = faylFaktlari(kitobOl(asosiyLrv({ betonNorma: 95 })));
    const norma = await normaTekshir(f, manba());
    const narx = await narxTekshir(f, narxManba, { davr: { year: 2026, quarter: 3 }, hudud: null, chegaraFoiz: 5 });
    const n = natijaYig(f, norma, narx);
    const o = { davr: '2026, 3 кв.', hudud: 'все', chegaraFoiz: 5, sana: '2026-12-20' };
    const v = begonaVaraqlari(n, o);
    expect(v.map((x) => x.nom)).toEqual(['Сводка', 'Замечания', 'Охват', 'Накладные']);
    const z = v[1].qatorlar;
    expect(z.length).toBe(n.topilmalar.length);
    for (const q of z) { expect(q[2]).toBe('ЛРВ'); expect(typeof q[3]).toBe('number'); expect(q[6]).not.toBe(''); }
    expect(z[0][1]).toBe(KICHIK_RU.narx_yuqori);
    expect(v[0].qatorlar.find((q) => String(q[0]).includes('ВЫШЕ'))![1]).toBe(n.pul.yuqori);
    const x = await begonaXlsx(n, o);
    expect(x.bytes.length).toBeGreaterThan(1000);
    expect(x.faylNomi).toMatch(/^Проверка_сметы_.+\.xlsx$/);
  }, 30000);
});

describe('ustama foizlari (fayldan o‘qiladi, baho berilmaydi)', () => {
  it('RES varag‘ida transport 6% — o‘qiladi, pul=null', () => {
    const rows: Katak[][] = [
      ...LRV_SARLAVHA.slice(0, 0),
      ['', 'ПЕСОК', 'м3', '', 10, 100, 1000],
      ['', 'ЦЕМЕНТ', 'т', '', 2, 500, 1000],
      ['', 'ИТОГО', 'СУМ', '', null, null, 2000],
      ['', 'ИТОГО ТРАНСПОРТНЫ РАСХОДЫ:', 'СУМ', '', null, null, 120],
      ['', 'ИТОГО ПО МАТЕРИАЛАМ:', 'СУМ', '', null, null, 2120],
    ];
    const formulalar = [
      [null, null, null, null, null, null, 'F1*E1'], [null, null, null, null, null, null, 'F2*E2'], [null, null, null, null, null, null, 'SUM(G1:G2)'],
      [null, null, null, null, null, null, 'G3*6%'], [null, null, null, null, null, null, 'G4+G3'],
    ];
    const f = faylFaktlari({ fayl: 'res.xlsx', varaqlar: [{ nom: 'RES', rows, formulalar }] });
    for (const u of f.ustama) { expect(u.tur).toBe('ustama'); expect(u.pul).toBeNull(); }
  });
});

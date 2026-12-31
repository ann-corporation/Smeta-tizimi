/**
 * Накопительная ведомость va Ф-3 — IMZOLANGAN JAMI (`t2_akt_podval.tekshiruv.imzo`): akt ustuni ВСЕГО, «с начала» va oy jamisi yadro
 * bahosidan (`f2AktBaho`), podval hisobidan farqi ochiq satrda. Imzosiz aktda hujjat o'zgarmaydi. Raqamlar uydirma (`f2-imzo.test.ts` bilan bir xil).
 */
import { describe, expect, it } from 'vitest';
import type { T2Qator } from '../api/supabase';
import type { F2Tafsilot } from '../api/t2-narx';
import type { F2HujjatKonteksti } from '../api/f2-hujjat-kontekst';
import type { NakopitelniyQator } from '../api/t2-nakopitelniy';
import type { AktPodvalQator } from './akt-podval';
import { f3ShartnomaYigish, forma3Hujjat, type Forma3Manba } from './forma3-export';
import { oyAktlarBahosi } from './f2-oylik-paket/portfel';
import { hujjatTekshir } from './hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from './hujjat-yozuvchi/test-formula';
import { f2AktUstunlari } from './nakopitelniy-akt-ustun';
import { nakopitelniyVedomostHujjat, type NakopitelniyOylar } from './nakopitelniy-vedomost-export';
import { NAKRUTKA_STANDART } from './nakrutka-kaskad';

const NK = { ...NAKRUTKA_STANDART };
const CTX: F2HujjatKonteksti = { imzo: {}, shartnoma: null, nakrutka: NK, podval: null, svodYaxlit: null };
const SMETA = [{ id: 1, obyekt_id: 1, kompaniya_id: 1, ota_id: null, tartib: 1, tur: 'mat', kod: null, nom: 'Beton', birlik: 'm3', hajm: 100, narx: 100000, summa: null, kat: 'МАТ', versiya: 1 }] as unknown as T2Qator[];
const FARQ = 'КОРРЕКТИРОВКА ДО СУММЫ ПОДПИСАННОГО ДОКУМЕНТА, С НДС';
const VSEGO_IMZO = 'ВСЕГО ПО ПОДПИСАННОМУ ДОКУМЕНТУ, С НДС';
const FARQ_JAMI = 'КОРРЕКТИРОВКА ДО СУММ ПОДПИСАННЫХ ДОКУМЕНТОВ';
const VSEGO_JAMI = 'ВСЕГО С НДС ПО АКТАМ Ф-2 (С НАЧАЛА СТРОИТЕЛЬСТВА)';

type Akt = { id: number; oy: string; hajm: number; storno?: number };
type Podval = Partial<AktPodvalQator>;
const IMZO: Podval = { hujjat_itogo4: 1500000, hujjat_nds: 180000, hujjat_vsego: 1680000, tekshiruv: { imzo: { ustamasiz: 1000000, manba: 'reestr' } } };
const A5: Akt = { id: 5, oy: '2026-03', hajm: 10 };
const A6: Akt = { id: 6, oy: '2026-04', hajm: 7 };

/** Aktlar → yadro bahosi (portfel yo'li) → ustunlar → hujjat: ishlab chiqarishdagi zanjirning o'zi. */
function qur(aktlar: Akt[], podvallar: Record<string, Podval>, davr: string) {
  const tafsilot = aktlar.map((a) => ({ akt_id: a.id, obyekt_id: 1, tur: 'f2', oy: `${a.oy}-01`, akt_holat: 'tasdiqlangan', raqam: String(a.id), akt_qator_id: a.id, qator_id: 1, nom: 'Beton', birlik: 'm3', kat: 'МАТ', qator_tur: 'mat',
    hajm: a.hajm, narx: 100000, summa: a.hajm * 100000, certified_quantity: a.hajm, certified_unit_price: 100000, certified_amount: a.hajm * 100000 }) as unknown as F2Tafsilot);
  const m = {
    smeta: SMETA, kontekst: CTX, tafsilot,
    podvallar: new Map(Object.entries(podvallar).map(([k, x]) => [k, { akt_id: Number(k.split(':')[0]), blok: k.split(':')[1], nk: NK, ishora: 1, tekshiruv: {}, ...x } as AktPodvalQator] as const)),
    aktQatorlar: new Map(aktlar.map((a) => [a.id, [{ qator_id: 1, certified_quantity: a.hajm, certified_unit_price: 100000, certified_amount: a.hajm * 100000, raw_snapshot: a.storno ? { source: 'storno', stornoOf: a.storno } : null }]] as const)),
  };
  const baho = oyAktlarBahosi(m, aktlar.map((a) => ({ id: a.id, oy: `${a.oy}-01`, raqam: String(a.id) })), 'T', new Map(aktlar.map((a) => [a.id, String(a.id)] as const)))
    .map((b) => ({ ...b, oy: aktlar.find((a) => a.id === b.aktId)!.oy }));
  const jami = aktlar.reduce((t, a) => t + a.hajm, 0);
  const q = { qator_id: 1, tartib: 1, tur: 'mat', kod: null, nom: 'Beton', birlik: 'm3', kat: 'МАТ', qoshimcha: false, zamena: false, smeta_hajm: 100, smeta_narx: 100000, smeta_summa: 10000000, fakt_hajm: 50, fakt_summa: 5000000,
    oldingi_hajm: 0, oldingi_summa: 0, joriy_hajm: jami, joriy_summa: jami * 100000, joriy_qoralama_summa: 0, jami_hajm: jami, jami_summa: jami * 100000, f2_mumkin_hajm: 0, qoldiq_hajm: 0, qoldiq_summa: 0,
    jami_baseline_summa: 0, jami_actual_summa: null, narx_variance_summa: 0, bajarilish_foiz: null } as NakopitelniyQator;
  const oylar = f2AktUstunlari(tafsilot, davr, baho);
  const hujjat = (x: NakopitelniyOylar = oylar) => {
    const h = nakopitelniyVedomostHujjat([q], { obyektNom: 'T', davr, ndsFoiz: 12, nakrutka: NK, oylar: x });
    const kataklar = hujjatTekshir(h.bytes).varaqlar[0].kataklar;
    /** Nomi `matn` bilan boshlangan satrlarning berilgan ustundagi qiymatlari. */
    const qiymat = (matn: string, ustun: string) => kataklar.filter((k) => k.ref.startsWith('C') && k.matn?.toUpperCase().startsWith(matn)).map((k) => kataklar.find((z) => z.ref === ustun + k.ref.slice(1))?.v).filter((v) => v != null && v !== '').map(Number);
    return { ...h, kataklar, qiymat };
  };
  return { baho, oylar, hujjat };
}
/** Akt pul ustunlari tartib bilan: K, M, O …; «с начала» summasi — oxirgi aktdan keyingi ikkinchi ustun. */
const ustun = (i: number) => 'KMOQS'[i];

const SIZ = qur([A5, A6], { '5:': {}, '6:': {} }, '2026-04');
const BILAN = qur([A5, A6], { '5:': IMZO, '6:': {} }, '2026-04');
const siz = SIZ.hujjat();
const hisob5 = SIZ.baho[0].qqsBilan!;
const v6 = SIZ.baho[1].qqsBilan!;

describe('nakopitelniy: imzolangan jami', () => {
  const h = BILAN.hujjat();
  it('akt ustuni ВСЕГО imzolangan summa, farq ochiq satrda; podval hisobi ham ko‘rinib turadi', () => {
    expect(hisob5).not.toBe(1680000);
    expect(BILAN.baho.map((b) => b.imzoAmalda)).toEqual([true, undefined]);
    expect(h.qiymat('ВСЕГО К ОПЛАТЕ', ustun(0))).toEqual([hisob5]);
    expect(h.qiymat(FARQ, ustun(0))[0]).toBeCloseTo(1680000 - hisob5, 2);
    expect(h.qiymat(VSEGO_IMZO, ustun(0))).toEqual([1680000]);
    expect(h.kaskad![ustun(0)]).toMatchObject({ pryamye: 1000000, itogo4: 1500000, nds: 180000, vsego: 1680000 });
  });
  it('oddiy akt ustunida imzo satri yo‘q, summasi avvalgidek', () => {
    expect(h.qiymat(VSEGO_IMZO, ustun(1))).toEqual([]);
    expect(h.qiymat('ВСЕГО К ОПЛАТЕ', ustun(1))).toEqual([v6]);
  });
  it('«с начала» ВСЕГО imzolangan + oddiy; satrlar yig‘indisi farq satri bilan yopiladi', () => {
    const c = ustun(2);
    expect(h.qiymat(VSEGO_JAMI, c)[0]).toBeCloseTo(1680000 + v6, 2);
    expect(h.kOplata.jami).toBeCloseTo(1680000 + v6, 2);
    expect(h.qiymat(FARQ_JAMI, c)[0]).toBeCloseTo(1680000 - hisob5, 2);
    const [i4, nds] = ['ИТОГО-4 (БЕЗ НДС) — СУММА', 'НДС — СУММА'].map((x) => h.qiymat(x, c)[0]);
    expect(i4 + nds + h.qiymat(FARQ_JAMI, c)[0]).toBeCloseTo(1680000 + v6, 2);
    expect(h.kaskad![c]!.itogo4 + h.kaskad![c]!.nds).toBeCloseTo(1680000 + v6, 2);
  });
  it('oy jamisi: imzolangan akt oyida imzolangan summa, boshqa oyda o‘sha oy aktlari', () => {
    expect(h.kOplata.davr).toBeCloseTo(v6, 2);
    expect(qur([A5], { '5:': IMZO }, '2026-03').hujjat().kOplata).toEqual({ davr: 1680000, jami: 1680000 });
  });
  it('tirik formulalar qayta hisoblanganda ham shu summalar', () => {
    expect(formulalarniQaytaHisobla(h.bytes)).toMatchObject({ xato: [], farq: [] });
  });
  it('akt podvali qiymat qatorlaridan ko‘chirilganda ham imzolangan jami va farq satri', () => {
    const qatorlar = [['pryamye', 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', 1000000], ['itogo4', 'ИТОГО-4', 1266640.32], ['nds', 'НДС', 151996.84], ['vsego', 'ВСЕГО ПО АКТУ', 1418637.16]].map(([kod, nom, summa]) => ({ kod, nom, foiz: null, summa, manzil: '' })) as AktPodvalQator['qatorlar'];
    const x = qur([A5, A6], { '5:': { ...IMZO, qatorlar }, '6:': {} }, '2026-04').hujjat();
    expect(x.qiymat('ВСЕГО ПО АКТУ', ustun(0))).toEqual([1418637.16]);
    expect(x.qiymat(FARQ, ustun(0))).toEqual([261362.84]);
    expect(x.qiymat(VSEGO_IMZO, ustun(0))).toEqual([1680000]);
    expect(x.kOplata.jami).toBeCloseTo(1680000 + v6, 2);
    expect(formulalarniQaytaHisobla(x.bytes)).toMatchObject({ xato: [], farq: [] });
    // Imzo yo'q: ko'chirilgan podval avvalgidek, qo'shimcha satrsiz.
    const y = qur([A5, A6], { '5:': { hujjat_vsego: 1418637.16, qatorlar }, '6:': {} }, '2026-04').hujjat();
    expect(y.kataklar.some((k) => k.matn?.toUpperCase().includes('КОРРЕКТИРОВКА ДО'))).toBe(false);
    expect(y.kOplata.jami).toBeCloseTo(1418637.16 + v6, 2);
  });
  it('to‘liq storno: ustun aynan teskari, «с начала» da imzolangan akt nolga tushadi', () => {
    const x = qur([A5, A6, { id: 7, oy: '2026-05', hajm: -10, storno: 5 }], { '5:': IMZO, '6:': {} }, '2026-05').hujjat();
    expect(x.qiymat(VSEGO_IMZO, ustun(2))).toEqual([-1680000]);
    expect(x.qiymat(FARQ, ustun(2))[0]).toBe(-x.qiymat(FARQ, ustun(0))[0]);
    expect(x.kOplata.davr).toBe(-1680000);
    expect(x.kOplata.jami).toBeCloseTo(v6, 2);
    expect(x.qiymat(VSEGO_JAMI, ustun(3))[0]).toBeCloseTo(v6, 2);
    expect(formulalarniQaytaHisobla(x.bytes)).toMatchObject({ xato: [], farq: [] });
  });
  it('qisman storno: imzo amal qilmaydi — o‘z qatorlari va foizidan, imzo satrisiz', () => {
    const x = qur([A5, A6, { id: 8, oy: '2026-05', hajm: -4, storno: 5 }], { '5:': IMZO, '6:': {} }, '2026-05');
    const kutilgan = qur([{ id: 8, oy: '2026-05', hajm: -4, storno: 5 }], { '5:': {} }, '2026-05').baho[0].qqsBilan!;
    const d = x.hujjat();
    expect(d.qiymat(VSEGO_IMZO, ustun(2))).toEqual([]);
    expect(d.qiymat('ВСЕГО К ОПЛАТЕ', ustun(2))).toEqual([kutilgan]);
    expect(d.kOplata.jami).toBeCloseTo(1680000 + v6 + kutilgan, 2);
  });
  it('imzosiz yoki amalda bo‘lmagan imzo: hujjat katakma-katak avvalgidek', () => {
    expect(siz.kataklar.some((k) => /ПОДПИСАННОМУ ДОКУМЕНТУ|КОРРЕКТИРОВКА ДО/i.test(k.matn ?? ''))).toBe(false);
    expect(SIZ.oylar.aktlar!.every((a) => !('imzo' in a))).toBe(true);
    // Qatorlar imzolangandan keyin o'zgargan: imzo e'tiborsiz (nazorat satrlari o'z joyida).
    const x = qur([{ ...A5, hajm: 9 }, A6], { '5:': IMZO, '6:': {} }, '2026-04');
    expect(x.baho[0].imzoAmalda).toBeUndefined();
    expect(x.hujjat().qiymat(VSEGO_IMZO, ustun(0))).toEqual([]);
    // Imzolangan summa podval hisobiga teng: ortiqcha satr yo'q.
    const teng = qur([A5, A6], { '5:': { ...IMZO, hujjat_itogo4: SIZ.baho[0].ustamali, hujjat_nds: SIZ.baho[0].qqs, hujjat_vsego: hisob5 }, '6:': {} }, '2026-04').hujjat();
    expect(teng.kataklar).toEqual(siz.kataklar);
  });
});

describe('Ф-3: imzolangan jami', () => {
  const manba: Forma3Manba = {
    nakopitelniy: [{ obyekt_id: 1, obyektNom: 'T', qatorlar: [{ qator_id: 1, tur: 'mat', kat: 'МАТ', nom: 'Beton', birlik: 'm3', smeta_hajm: 100, smeta_narx: 100000, smeta_summa: 10000000 } as NakopitelniyQator] }],
    f2Oylik: [{ obyekt_id: 1, qator_id: 1, oy: '2026-03', summa: 1000000, akt_id: 5 }, { obyekt_id: 1, qator_id: 1, oy: '2026-04', summa: 700000, akt_id: 6 }],
  };
  it('obyekt va shartnoma Ф-3: oy va «с начала» imzolangan summalardan; podval hisobidan farqi izohlanadi', () => {
    const mart = BILAN.baho.filter((b) => b.oy === '2026-03');
    const f = forma3Hujjat(manba, { obyektNom: 'T', davr: '2026-03', asosiyObyektId: 1, nakrutka: NK, davrAktlari: mart, aktlarJami: BILAN.baho });
    expect(f.oyKOplate).toBe(1680000);
    expect(f.diqqat.some((d) => d.sabab.includes('к оплате принята сумма актов Ф-2'))).toBe(true);
    const y = f3ShartnomaYigish([{ obyekt_id: 1, obyektNom: 'T', manba, nakrutka: NK, davrAktlari: BILAN.baho.filter((b) => b.oy === '2026-04'), aktlarJami: BILAN.baho }], '2026-04');
    expect(y.jami.H.vsego).toBeCloseTo(1680000 + v6, 2);
    expect(y.jami.H.itogo4).toBeCloseTo(1500000 + BILAN.baho[1].ustamali!, 2);
    expect(y.jami.J.vsego).toBeCloseTo(v6, 2);
  });
});

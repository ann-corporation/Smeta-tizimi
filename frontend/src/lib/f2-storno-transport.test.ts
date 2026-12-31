/**
 * Storno bloki va TRANSPORT USULI: tkm / narx_ichida / ish materiallari storno blokida ham transport-% bazasidan chiqadi — server
 * (`_t2_summa_agg_v1` tr_ex_*) va yangi blok bilan bir xil. Shart: bir xil qatorlarning stornosi yangi blokning aynan teskarisi. Hammasi sintetik.
 */
import { describe, expect, it } from 'vitest';
import type { T2Qator } from '../api/supabase';
import type { F2Tafsilot } from '../api/t2-narx';
import type { F2HujjatKonteksti } from '../api/f2-hujjat-kontekst';
import type { AktPodvalQator } from './akt-podval';
import { f2AktBaho, f2AktTayyorla } from './f2-akt-eksport';
import { f2Hujjat } from './f2-hujjat';
import { eskiBloklarHujjat, pereraschetBaholash, pereraschetBloklari } from './f2-pereraschet';
import { f2KatKesim, type F2Qator } from './f2-tayyor';
import { transportUsulXaritasi } from './f2-transport';
import { hujjatTekshir } from './hujjat-yozuvchi';
import { formulalarniQaytaHisobla } from './hujjat-yozuvchi/test-formula';

const NK = { ТРАНСПОРТ_МАТЕРИАЛ: 5, СКЛАДСКИЕ_МАТЕРИАЛ: 2, СКЛАДСКИЕ_МК: 1, ТРАНСПОРТ_КАБЕЛЬ: 3, ПРОЧИЕ_ПОДРЯДЧИК: 10, ТРАНСПОРТ_ОБОРУД: 4, ЗАГОТ_СКЛАД_ОБОРУД: 2, СТРАХОВАНИЕ: 1, РИСК: 1, НДС: 12 };
const CTX: F2HujjatKonteksti = { imzo: {}, shartnoma: null, nakrutka: NK, podval: null, svodYaxlit: null };
const qator = (id: number, kat: string, narx: number, transport_usul: string | null, x: Record<string, unknown> = {}) =>
  ({ id, obyekt_id: 1, kompaniya_id: 1, ota_id: null, tartib: id, tur: kat === 'ОБ' ? 'ob' : 'mat', kod: null, nom: `M${id}`, birlik: 't', hajm: 100, narx, summa: null, kat, versiya: 1, transport_usul, ...x }) as unknown as T2Qator;
const SMETA = [qator(1, 'МАТ', 1000, 'tkm'), qator(2, 'МАТ', 700, 'narx_ichida'), qator(3, 'КАБ', 500, 'ish'), qator(4, 'ОБ', 900, 'narx_ichida'), qator(5, 'МАТ', 400, null), qator(6, 'МАТ', 300, 'foiz')];
const USULSIZ = SMETA.map((r) => ({ ...r, transport_usul: null }));

/** Bitta akt: hamma qatorlar `hajm` bilan; `storno` berilsa — shu aktning storno bloki. */
function akt(smeta: T2Qator[], hajm: number, storno?: number, holat = 'tasdiqlangan', podvallar = new Map<string, AktPodvalQator>()) {
  const pul = smeta.filter((r) => r.tur !== 'rz');
  const lines = pul.map((r) => ({ akt_id: 9, obyekt_id: 1, tur: 'f2', oy: '2026-03-01', akt_holat: holat, akt_qator_id: r.id, qator_id: r.id, nom: r.nom, birlik: r.birlik, kat: r.kat, qator_tur: r.tur, hajm, narx: r.narx, summa: hajm * Number(r.narx),
    certified_quantity: hajm, certified_unit_price: r.narx, certified_amount: hajm * Number(r.narx) }) as unknown as F2Tafsilot);
  const aktQatorlar = lines.map((l) => ({ qator_id: l.qator_id, certified_quantity: hajm, certified_unit_price: l.narx, certified_amount: l.summa, raw_snapshot: storno ? { source: 'storno', stornoOf: storno } : null }));
  const t = f2AktTayyorla({ smeta, lines, aktQatorlar, podvallar, kontekst: CTX, akt: { id: 9, oy: '2026-03-01', raqam: '9', holat }, obyektNom: 'T', raqamlar: new Map([[5, '5']]) })!;
  const b = f2AktBaho(t, CTX);
  return { t, aktQatorlar, jami: [b.ustamasiz, b.ustamali, b.qqs, b.qqsBilan].map((x) => x!), hujjat: () => f2Hujjat(t.bolimlar, t.qatorlar, t.opsiya).bytes };
}
const teskari = (xs: number[]) => xs.map((x) => -x);
const hQiymat = (bytes: Uint8Array, matn: string, ustun = 'H') => {
  const k = hujjatTekshir(bytes).varaqlar[0].kataklar;
  return k.filter((x) => x.matn?.toUpperCase().startsWith(matn.toUpperCase())).map((x) => k.find((z) => z.ref === ustun + x.ref.slice(1))).filter((x) => x != null && (x.v != null || !!x.matn));
};

describe('storno bloki: transport usuli', () => {
  it('bir xil qatorlar: storno yangi blokning aynan teskarisi (obyekt podvali ham, hujjatning o‘z podvali ham)', () => {
    const yangi = akt(SMETA, 10);
    // Sinov ma'nosi: usulsiz hisob boshqa summa beradi.
    expect(yangi.jami[3]).toBeLessThan(akt(USULSIZ, 10).jami[3]);
    expect(akt(SMETA, -10, 5).jami).toEqual(teskari(yangi.jami));
    const pv = new Map([['5:', { akt_id: 5, blok: '', nk: { ...NK, ТРАНСПОРТ_МАТЕРИАЛ: 7 }, ishora: 1, tekshiruv: {} } as unknown as AktPodvalQator], ['9:', { akt_id: 9, blok: '', nk: { ...NK, ТРАНСПОРТ_МАТЕРИАЛ: 7 }, ishora: 1, tekshiruv: {} } as unknown as AktPodvalQator]]);
    expect(akt(SMETA, -10, 5, 'tasdiqlangan', pv).jami).toEqual(teskari(akt(SMETA, 10, undefined, 'tasdiqlangan', pv).jami));
  });
  it('kesimda chiqariladigan summalar kategoriya bo‘yicha; «foiz» va usulsiz material bazada qoladi', () => {
    expect(akt(SMETA, -10, 5).t.eskiBloklar[0].kesim.transportChiqar).toEqual({ ТР_МАТ: -17000, ТР_КАБ: -5000, ТР_ОБ: -9000 });
    expect(akt(USULSIZ, -10, 5).t.eskiBloklar[0].kesim.transportChiqar).toBeUndefined();
  });
  it('kesim qayta yig‘ilganda ham (bolasi bor ish o‘z summasi bilan) usul saqlanadi', () => {
    const s = [qator(20, 'МАТ', 0, null, { tur: 'bl', kat: null, nom: 'ISH', narx: 50 }), qator(21, 'МАТ', 1000, 'tkm', { ota_id: 20 }), qator(22, 'МАТ', 400, null, { ota_id: 20 })];
    const b = akt(s, -10, 5).t.eskiBloklar[0];
    expect(b.kesim.summalar).toEqual({ МАТ: -14000 });
    expect(b.kesim.transportChiqar).toEqual({ ТР_МАТ: -10000 });
  });
  it('Ф-2 Excel: storno podvali yadro bahosi bilan teng, ayirma satri va belgi ustuni bor, tirik formulalar ham shu natijani beradi', () => {
    const s = akt(SMETA, -10, 5, 'qoralama');
    const bytes = s.hujjat();
    expect(Number(hQiymat(bytes, 'ВСЕГО К ОПЛАТЕ — СТОРНО')[0]!.v)).toBe(s.jami[3]);
    const ayirma = hQiymat(bytes, 'в т.ч. материалы с отдельным транспортом')[0]!;
    expect(Number(ayirma.v)).toBe(-17000);
    expect(ayirma.f).toContain('SUMIFS(');
    expect(hQiymat(bytes, 'M1', 'L')[0]!.matn).toBe('tkm');
    expect(formulalarniQaytaHisobla(bytes)).toMatchObject({ xato: [], farq: [] });
    // Transport belgisi yo'q hujjatda na ustun, na ayirma satri paydo bo'ladi.
    const oddiy = akt(USULSIZ, -10, 5).hujjat();
    expect(hQiymat(oddiy, 'в т.ч.')).toEqual([]);
    expect(hujjatTekshir(oddiy).varaqlar[0].kataklar.some((k) => /^L\d+$/.test(k.ref) && k.matn)).toBe(false);
  });
  it('F-2 tayyorlash oynasi yo‘li: storno va shu qatorlar qaytadan — sof jami 0; hujjat ham shunday', () => {
    // Eski smeta versiyasidagi storno qatori ham (usul blokning o'zidan, `rows` da qator yo'q).
    const bloklar = pereraschetBloklari(akt(SMETA, -10, 5).aktQatorlar, new Map(SMETA.map((r) => [r.id, r] as const)), new Map([[5, '5']]));
    const yangi = SMETA.map((r) => ({ id: r.id, tur: r.tur, kat: r.kat, hajm: 10, narx: r.narx, summa: 10 * Number(r.narx) })) as unknown as F2Qator[];
    const b = pereraschetBaholash(bloklar, () => null, f2KatKesim(yangi, transportUsulXaritasi(SMETA)), { podval: null, koef: NK });
    expect(b.eski!.qqsBilan).toBe(-b.yangi!.qqsBilan!);
    expect(b.sof.qqsBilan).toBe(0);
    const h = f2Hujjat([], [], { obyektNom: 'T', davr: '2026-03-01', nakrutka: NK, ndsFoiz: 12, rows: [], eskiBloklar: eskiBloklarHujjat(bloklar, () => null) });
    expect(Number(hQiymat(h.bytes, 'ВСЕГО К ОПЛАТЕ — СТОРНО')[0]!.v)).toBe(b.eski!.qqsBilan);
  });
});

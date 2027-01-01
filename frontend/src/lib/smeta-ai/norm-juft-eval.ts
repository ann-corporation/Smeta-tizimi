/**
 * Norma topish aniqligi: «ish yozuvi -> smetachi ishlatgan norma» juftlari bo'yicha o'lchov (AI'siz, tarmoqsiz).
 *
 * Juftlar repodan TASHQARIDA turadi (repo ochiq). Katalog ikki xil bo'lishi mumkin: to'liq normativ kutubxona relizi (noutbukda) yoki
 * juftlar faylidagi `katalog` (faqat shu smetalarda uchragan normalar — raqiblar kam, raqam to'liq kutubxonadagidan yuqori chiqadi).
 * Natija ikki yarmga bo'lib beriladi: `sozlash` (qoidalar shunga qarab yozilgan) va `sinov` (faqat o'lchash uchun); bo'linish norma JADVALI
 * bo'yicha, bir jadval ikki yarmga tushmaydi.
 */
import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { AiKatalog } from './worker';
import { avtoTanlov, jadvalKalit } from './worker';
import { kodKalit } from './resurs-kalit';
import { birlikFiltri, birlikOl } from '../smeta-royxat/birlik';

export type NormJuft = { kod: string; nom: string; birlik: string | null; bolim?: string[] };
export type NormJuftToplam = { katalog: Array<{ kod: string; nom: string; birlik: string | null }>; juftlar: NormJuft[] };

/** Faqat qidiruv uchun yetarli katalog (retseptsiz): eval va testlar ishlatadi. */
export function royxatKatalogi(rows: ReadonlyArray<{ kod: string; nom: string; birlik: string | null; jadval?: string | null }>, toplamNomi: Record<string, string> = {}): AiKatalog {
  const jadval = new Map<string, string | null>();
  const works = rows.map((r, i): NormWork => {
    const id = `k${i}`; jadval.set(id, r.jadval ?? null);
    const coll = /^([ЕEЦСУ]\d{1,2})(?=-)/i.exec(r.kod)?.[1] ?? null;
    return { id, code: r.kod, name: r.nom, unitCode: r.birlik, collection: coll, section: null, subsection: null, tableCode: jadvalKalit(r.kod) } as NormWork;
  });
  const basis = (code: string | null) => {
    const b = birlikOl(code);
    return b ? { sourceUnitCode: code, scale: b.koef, unitLabel: b.birlik.toUpperCase(), evidence: 'eval', status: 'OBSERVED' } : { sourceUnitCode: code, scale: null, unitLabel: null, evidence: 'eval', status: 'UNRESOLVED' };
  };
  return { manifest: { revision: 'eval' }, allWorks: () => works, search: () => ({ rows: [], total: 0 }), unit: () => null, load: async () => undefined,
    tableLabel: (id: string) => jadval.get(id) ?? null, collectionTitle: (c: string | null) => (c ? toplamNomi[c.replace(/^E/, 'Е')] ?? null : null), sourceBasis: basis } as unknown as AiKatalog;
}

export type NormOlchov = { n: number; top1: number; top3: number; jadval1: number; avto: number; avtoAniqlik: number | null; topilmadi: number };
export type NormXato = { juft: NormJuft; topildi: string[]; holat: string };
const ulush = (a: number, n: number) => (n ? Math.round(a / n * 1000) / 1000 : 0);
/** Jadval kaliti: «Е11-1-11-1» -> «Е11-1-11» (harf ham solishtiriladi). */
const jk = (kod: string) => { const k = kodKalit(kod) ?? kod; return `${/^\D*/.exec(k)![0]}|${jadvalKalit(k)}`; };

export function normOlchov(juftlar: readonly NormJuft[], katalog: AiKatalog): { natija: NormOlchov; xatolar: NormXato[] } {
  let top1 = 0, top3 = 0, jadval1 = 0, avto = 0, avtoTogri = 0, topilmadi = 0, n = 0;
  const xatolar: NormXato[] = [];
  for (const j of juftlar) {
    const b = birlikOl(j.birlik);
    if (!b) continue;
    n++;
    const r = avtoTanlov(katalog, { qidiruv: [j.nom], birlik: b.birlik, birlikMatn: birlikFiltri(b.birlik), toplam: [], bolim: (j.bolim ?? []).join(' / ') });
    const kodlar = (r?.holat === 'TOPILMADI' ? [] : r?.nomzodlar ?? []).map(x => x.kod);
    const want = kodKalit(j.kod);
    const ok1 = kodKalit(kodlar[0]) === want && kodlar.length > 0;
    if (ok1) top1++;
    if (kodlar.slice(0, 3).some(k => kodKalit(k) === want)) top3++;
    if (kodlar[0] && jk(kodlar[0]) === jk(j.kod)) jadval1++;
    if (!kodlar.length) topilmadi++;
    if (r?.avto && !r.avto.taxmin) { avto++; if (kodKalit(r.avto.kod) === want) avtoTogri++; }
    if (!ok1) xatolar.push({ juft: j, topildi: kodlar.slice(0, 3), holat: r?.holat ?? '-' });
  }
  return { natija: { n, top1: ulush(top1, n), top3: ulush(top3, n), jadval1: ulush(jadval1, n), avto: ulush(avto, n), avtoAniqlik: avto ? ulush(avtoTogri, avto) : null, topilmadi: ulush(topilmadi, n) }, xatolar };
}

/** Jadval bo'yicha ikki yarm: xesh juft -> sozlash, toq -> sinov (barqaror, tartibga bog'liq emas). */
export function yarmlarga(juftlar: readonly NormJuft[]): { sozlash: NormJuft[]; sinov: NormJuft[] } {
  const h = (s: string) => { let x = 7; for (const c of s) x = (x * 31 + c.codePointAt(0)!) >>> 0; return x; };
  return { sozlash: juftlar.filter(j => h(jk(j.kod)) % 2 === 0), sinov: juftlar.filter(j => h(jk(j.kod)) % 2 === 1) };
}

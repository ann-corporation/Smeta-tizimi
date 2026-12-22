/**
 * 1C uchun eksport: provodkalar, kontragentlar, hujjatlar (davr bo'yicha).
 *  - `model1c` — sof model (saqlangan jurnal va kontragentlardan; yangi hisob YO'Q, faqat guruhlash va tiyin yig'indisi);
 *  - `xlsx1c` — barqaror ustunli Excel (varaqlar: Meta, Provodkalar, Kontragentlar, Hujjatlar; 1-qator — sarlavha);
 *  - `xml1c` — oddiy XML (CommerceML EMAS), tashqi ishlov (обработка) o'qishi uchun.
 * Ustun tartibi/nomlari: docs/TASHQI_EKSPORT.md. `FORMAT_VERSIYA` ustun o'zgarsa oshiriladi.
 * Qaysi 1C konfiguratsiyasi bilan mosligi sinalmagan.
 */
import type { BuxProvodka } from '../../../api/t2-bux-hisob';
import type { Kontragent } from '../../../api/t2-kontragent';
import { tiyinMatn, tiyinOl, tiyinSonga, tiyinYigindi } from './tiyin';

export const FORMAT_VERSIYA = '1';

export const PROVODKA_USTUNLAR = ['Id', 'Sana', 'Debet', 'Kredit', 'Summa', 'KontragentId', 'KontragentSTIR', 'KontragentNomi', 'ShartnomaRaqami', 'ObyektId', 'HujjatTuri', 'HujjatId', 'Hujjat', 'Qism', 'Turi', 'StornoId', 'Izoh'] as const;
export const KONTRAGENT_USTUNLAR = ['KontragentId', 'STIR', 'Nomi', 'Rahbar', 'Manzil', 'MFO', 'HisobRaqam', 'QQSTolovchi', 'Mavqe'] as const;
export const HUJJAT_USTUNLAR = ['HujjatTuri', 'HujjatId', 'Sana', 'Hujjat', 'KontragentId', 'ShartnomaRaqami', 'ProvodkaSoni', 'Summa'] as const;

export type ProvodkaQ = {
  id: number; sana: string; dt: string; kt: string; summa: string; kontragentId: number | null; kontragentStir: string | null; kontragentNomi: string | null;
  shartnomaRaqami: string | null; obyektId: number | null; hujjatTuri: string; hujjatId: number | null; hujjat: string | null; qism: string; turi: string; stornoId: number | null; izoh: string | null;
};
export type KontragentQ = { kontragentId: number; stir: string | null; nomi: string | null; rahbar: string | null; manzil: string | null; mfo: string | null; hisobRaqam: string | null; qqsTolovchi: string | null; mavqe: string | null };
export type HujjatQ = { hujjatTuri: string; hujjatId: number | null; sana: string; hujjat: string | null; kontragentId: number | null; shartnomaRaqami: string | null; provodkaSoni: number; summa: string };
export type Model1c = {
  meta: { format: string; kompaniya: string | null; kompaniyaStir: string | null; dan: string; gacha: string; yaratildi: string; provodkaSoni: number; jamiSumma: string; kontragentSoni: number; hujjatSoni: number };
  provodkalar: ProvodkaQ[]; kontragentlar: KontragentQ[]; hujjatlar: HujjatQ[];
  /** Summasi tiyinga aniq sig'masligi sababli o'tkazilgan provodka id lari (bo'lsa — eksport bloklanadi). */
  noaniq: number[];
  jamiTiyin: bigint;
};

const bosh = (s: string | null | undefined) => (s != null && String(s).trim() !== '' ? String(s) : null);

export function model1c(p: {
  kompaniya: { nom: string | null; inn: string | null } | null; dan: string; gacha: string; yaratildi: string;
  provodkalar: ReadonlyArray<BuxProvodka>; kontragentlar: ReadonlyArray<Kontragent>;
}): Model1c {
  const tartib = [...p.provodkalar].sort((a, b) => (a.sana === b.sana ? a.id - b.id : a.sana < b.sana ? -1 : 1));
  const kRoyxat = new Map(p.kontragentlar.map((k) => [k.id, k]));
  const noaniq: number[] = [];
  const prov: ProvodkaQ[] = [];
  const tiyinlar: bigint[] = [];
  const hujjatGuruh = new Map<string, { q: ProvodkaQ; soni: number; tiyin: bigint }>();
  for (const x of tartib) {
    const c = tiyinOl(x.summa);
    if (c == null) { noaniq.push(x.id); continue; }
    const k = x.kontragent_id != null ? kRoyxat.get(x.kontragent_id) : undefined;
    const q: ProvodkaQ = {
      id: x.id, sana: x.sana.slice(0, 10), dt: x.dt, kt: x.kt, summa: tiyinMatn(c), kontragentId: x.kontragent_id, kontragentStir: bosh(k?.inn), kontragentNomi: bosh(x.kontragent ?? k?.nom),
      shartnomaRaqami: bosh(x.shartnoma_raqam), obyektId: x.obyekt_id, hujjatTuri: x.manba_id == null ? 'qolda' : x.manba_tur, hujjatId: x.manba_id, hujjat: bosh(x.hujjat),
      qism: x.qism, turi: x.tur, stornoId: x.storno_id, izoh: bosh(x.izoh),
    };
    prov.push(q); tiyinlar.push(c);
    const kalit = x.manba_id == null ? `qolda:${x.id}` : `${x.manba_tur}:${x.manba_id}`;
    const g = hujjatGuruh.get(kalit);
    if (g) { g.soni++; g.tiyin += c; } else hujjatGuruh.set(kalit, { q, soni: 1, tiyin: c });
  }
  const hujjatlar: HujjatQ[] = [...hujjatGuruh.values()].map((g) => ({
    hujjatTuri: g.q.hujjatTuri, hujjatId: g.q.hujjatId, sana: g.q.sana, hujjat: g.q.hujjat, kontragentId: g.q.kontragentId, shartnomaRaqami: g.q.shartnomaRaqami,
    provodkaSoni: g.soni, summa: tiyinMatn(g.tiyin),
  }));
  const idlar = [...new Set(prov.map((x) => x.kontragentId).filter((x): x is number => x != null))].sort((a, b) => a - b);
  const kontragentlar: KontragentQ[] = idlar.map((id) => {
    const k = kRoyxat.get(id);
    const nomi = k?.nom ?? prov.find((x) => x.kontragentId === id)?.kontragentNomi ?? null;
    return { kontragentId: id, stir: bosh(k?.inn), nomi, rahbar: bosh(k?.rahbar), manzil: bosh(k?.manzil), mfo: bosh(k?.mfo), hisobRaqam: bosh(k?.hisob_raqam),
      qqsTolovchi: k?.qqs_tolovchi == null ? null : k.qqs_tolovchi ? '1' : '0', mavqe: bosh(k?.mavqe) };
  });
  const jami = tiyinYigindi(tiyinlar);
  return {
    meta: { format: FORMAT_VERSIYA, kompaniya: bosh(p.kompaniya?.nom), kompaniyaStir: bosh(p.kompaniya?.inn), dan: p.dan, gacha: p.gacha, yaratildi: p.yaratildi,
      provodkaSoni: prov.length, jamiSumma: tiyinMatn(jami), kontragentSoni: kontragentlar.length, hujjatSoni: hujjatlar.length },
    provodkalar: prov, kontragentlar, hujjatlar, noaniq, jamiTiyin: jami,
  };
}

const provQator = (q: ProvodkaQ) => [q.id, q.sana, q.dt, q.kt, q.summa, q.kontragentId, q.kontragentStir, q.kontragentNomi, q.shartnomaRaqami, q.obyektId, q.hujjatTuri, q.hujjatId, q.hujjat, q.qism, q.turi, q.stornoId, q.izoh];
const kontrQator = (k: KontragentQ) => [k.kontragentId, k.stir, k.nomi, k.rahbar, k.manzil, k.mfo, k.hisobRaqam, k.qqsTolovchi, k.mavqe];
const hujjQator = (h: HujjatQ) => [h.hujjatTuri, h.hujjatId, h.sana, h.hujjat, h.kontragentId, h.shartnomaRaqami, h.provodkaSoni, h.summa];

/** Excel: Summa ustuni — HAQIQIY son (0.00 formati; tiyinGacha aniq ≤15 raqam), qolgan ustunlar matn/butun son. Sana — ISO matn (YYYY-MM-DD). */
export async function xlsx1c(m: Model1c): Promise<Uint8Array> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.created = new Date('2000-01-01T00:00:00Z');
  const meta = wb.addWorksheet('Meta');
  meta.addRow(['Kalit', 'Qiymat']);
  const metaQ: Array<[string, string | number | null]> = [
    ['Format', m.meta.format], ['Kompaniya', m.meta.kompaniya], ['KompaniyaSTIR', m.meta.kompaniyaStir], ['DavrDan', m.meta.dan], ['DavrGacha', m.meta.gacha], ['Yaratildi', m.meta.yaratildi],
    ['ProvodkaSoni', m.meta.provodkaSoni], ['JamiSumma', m.meta.jamiSumma], ['KontragentSoni', m.meta.kontragentSoni], ['HujjatSoni', m.meta.hujjatSoni],
  ];
  for (const r of metaQ) meta.addRow(r);
  const sheet = (nom: string, ustunlar: readonly string[], qatorlar: Array<Array<string | number | null>>, pulIdx: number) => {
    const ws = wb.addWorksheet(nom);
    ws.addRow([...ustunlar]);
    for (const q of qatorlar) {
      const r = ws.addRow(q.map((v, i) => (i === pulIdx && typeof v === 'string' ? tiyinSonga(BigInt(v.replace('.', ''))) : v)));
      if (pulIdx >= 0) r.getCell(pulIdx + 1).numFmt = '0.00';
    }
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  };
  sheet('Provodkalar', PROVODKA_USTUNLAR, m.provodkalar.map(provQator), 4);
  sheet('Kontragentlar', KONTRAGENT_USTUNLAR, m.kontragentlar.map(kontrQator), -1);
  sheet('Hujjatlar', HUJJAT_USTUNLAR, m.hujjatlar.map(hujjQator), 7);
  const buf = await wb.xlsx.writeBuffer();
  return new Uint8Array(buf as ArrayBuffer);
}

const xmlQiymat = (s: string) => s.replace(/[^\u0009\u000a\u000d\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const atr = (nom: string, v: string | number | null) => (v == null ? '' : ` ${nom}="${xmlQiymat(String(v))}"`);

/** Oddiy XML (UTF-8, LF). Bo'sh qiymat — atribut yozilmaydi. Summa — nuqtali matn ("1234.50"). */
export function xml1c(m: Model1c): string {
  const L: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
  L.push(`<QuraiEksport${atr('format', m.meta.format)}${atr('kompaniya', m.meta.kompaniya)}${atr('kompaniya_stir', m.meta.kompaniyaStir)}${atr('dan', m.meta.dan)}${atr('gacha', m.meta.gacha)}${atr('yaratildi', m.meta.yaratildi)}>`);
  L.push('  <Kontragentlar>');
  for (const k of m.kontragentlar) L.push(`    <Kontragent${atr('id', k.kontragentId)}${atr('stir', k.stir)}${atr('nomi', k.nomi)}${atr('rahbar', k.rahbar)}${atr('manzil', k.manzil)}${atr('mfo', k.mfo)}${atr('hisob_raqam', k.hisobRaqam)}${atr('qqs_tolovchi', k.qqsTolovchi)}${atr('mavqe', k.mavqe)}/>`);
  L.push('  </Kontragentlar>', '  <Hujjatlar>');
  for (const h of m.hujjatlar) L.push(`    <Hujjat${atr('turi', h.hujjatTuri)}${atr('id', h.hujjatId)}${atr('sana', h.sana)}${atr('nomi', h.hujjat)}${atr('kontragent_id', h.kontragentId)}${atr('shartnoma', h.shartnomaRaqami)}${atr('provodka_soni', h.provodkaSoni)}${atr('summa', h.summa)}/>`);
  L.push('  </Hujjatlar>', '  <Provodkalar>');
  for (const q of m.provodkalar) L.push(`    <Provodka${atr('id', q.id)}${atr('sana', q.sana)}${atr('debet', q.dt)}${atr('kredit', q.kt)}${atr('summa', q.summa)}${atr('kontragent_id', q.kontragentId)}${atr('shartnoma', q.shartnomaRaqami)}${atr('obyekt_id', q.obyektId)}${atr('hujjat_turi', q.hujjatTuri)}${atr('hujjat_id', q.hujjatId)}${atr('hujjat', q.hujjat)}${atr('qism', q.qism)}${atr('turi', q.turi)}${atr('storno_id', q.stornoId)}${atr('izoh', q.izoh)}/>`);
  L.push('  </Provodkalar>');
  L.push(`  <Jami${atr('provodka_soni', m.meta.provodkaSoni)}${atr('summa', m.meta.jamiSumma)}/>`, '</QuraiEksport>');
  return L.join('\n') + '\n';
}

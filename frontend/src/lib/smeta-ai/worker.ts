/**
 * Smetachi AI — browser orchestrator. The model proposes WHAT to do; this code does everything that must
 * be exact: catalogue search over the real normative corpus, unit compatibility, quantity arithmetic and
 * the single undoable batch of studio commands. Nothing is written until the user presses "add".
 */
import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { NormDetailSource } from '../catalog-extraction/norm-remote';
import { unitKey, type UnitEntry } from '../catalog-extraction/norm-shards';
import { snapshotWork, catalogueBasis } from '../smeta-studio/catalog-bridge';
import type { StudioCommand } from '../smeta-studio/commands';
import type { EstimateDoc, UnitBasis } from '../smeta-studio/model';
import { ifodaHisobla } from './ifoda';
import { includedWorkReviews } from './included-work';
import type { Birlik, IshNiyati, TanlovNomzodi, TanlovSorovi } from './protokol';
import { MatnIndeks } from './matn-qidiruv';
import { NormMoslash, type MoslashNomzod } from './norm-moslash';
import type { Xotira } from './norm-xotira';
import type { TajribaIndeks } from './tajriba-qidir';
import { kodKalit } from './resurs-kalit';

export type AiKatalog = NormDetailSource & {
  search(q: string, page: number): { rows: NormWork[]; total: number };
  /** Optional ranked any-word search (RemoteNormCatalog). */
  searchAny?(stems: string[], limit?: number, minHits?: number): NormWork[];
  unit(code: string | null): UnitEntry | null;
  sourceBasis?(code: string | null): UnitBasis;
  load(workId: string): Promise<void>;
  tableLabel(workId: string): string | null;
  manifest: { revision: string };
  /** Optional full work list for ranked (BM25) retrieval — RemoteNormCatalog provides it. */
  allWorks?(): NormWork[];
  collectionTitle?(code: string | null): string | null;
};

export type MoslashKatalog = Pick<AiKatalog, 'allWorks' | 'collectionTitle' | 'tableLabel' | 'unit' | 'sourceBasis'>;
export type IshMoslashSorovi = Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string; id?: string; bolim?: string };
export type QoshniIsh = Pick<AiIsh, 'id' | 'bolim'> & { tanlangan: Pick<TanlanganIsh, 'kod'> | null };
const workMeasure = (k: Pick<AiKatalog, 'unit' | 'sourceBasis'>, code: string | null) => k.unit(code)?.text ?? (k.sourceBasis ? code : null);

type IshIndeksi = { idx: MatnIndeks; works: NormWork[]; byId: Map<string, number> };
const ISH_INDEKS = new WeakMap<object, IshIndeksi>();
/** One BM25 index per catalogue revision: work name + its table title (what kind of work it is). */
export function ishIndeksi(k: AiKatalog): IshIndeksi | null {
  if (!k.allWorks) return null;
  let x = ISH_INDEKS.get(k);
  if (!x) {
    const works = k.allWorks();
    const idx = new MatnIndeks(works.map((w, i) => ({ id: i, matn: w.name ?? '', kontekst: k.tableLabel(w.id) })));
    x = { idx, works, byId: new Map(works.map((w, i) => [w.id, i])) };
    ISH_INDEKS.set(k, x);
  }
  return x;
}
const KOD = /^[EЕЦУCС]\d{1,3}(?:[-–—−]\d+){1,4}$/i;
const EXACT_WORKS = new WeakMap<MoslashKatalog, Map<string, NormWork[]>>();

function exactWorkIndex(k: MoslashKatalog): Map<string, NormWork[]> {
  let codes = EXACT_WORKS.get(k);
  if (!codes) {
    codes = new Map();
    for (const work of k.allWorks!()) {
      const workCode = kodKalit(work.code);
      if (!workCode) continue;
      const variants = codes.get(workCode);
      if (variants) variants.push(work);
      else codes.set(workCode, [work]);
    }
    EXACT_WORKS.set(k, codes);
  }
  return codes;
}
/** Ranked retrieval: every phrasing, collection hint as a boost, unit-incompatible works dropped, ≤3 variants per table. */
/**
 * Norm variants carrying a condition the user never stated (production run: a plain brick wall became «с облицовкой лицевым
 * кирпичом»). A candidate with such a condition is offered only when the description mentions it.
 */
const AYTILMAGAN_SHART: Array<[RegExp, RegExp]> = [
  [/ОБЛИЦОВК|ЛИЦЕВ/i, /облиц|лицев|lits|fasad|qoplama/i],
  [/СЕЙСМИЧ/i, /сейсм|seysm/i],
  [/МЕРЗЛ/i, /мерзл|muzla/i],
  [/С\s+КРЕПЛЕНИ/i, /крепл|krepl|mahkamla/i],
  [/ТЕПЛОИЗОЛЯЦ|УТЕПЛ/i, /тепло|утепл|issiqlik|izolyats/i],
  [/ВОЗДУШН\S*\s+ПРОСЛОЙК|КОЛОДЦЕВ/i, /прослой|колодц|bo['‘’]?shliq/i],
  // Production run 2026-10-16 (Amfiteatr): hand excavation got the conveyor norm E1-2-64, soil haulage the embankment norm E1-2-19.
  [/ТРАНСПОРТЕР|КОНВЕЙЕР/i, /транспортер|конвейер|transporter|konveyer/i],
  [/С\s+ПОДЪЕМОМ\s+КРАН/i, /кран|kran/i],
  [/ОТБОЙН\S*\s+МОЛОТК/i, /отбойн|молотк|bolg['‘’]?a/i],
  [/ДЕЙСТВУЮЩ\S*\s+ЖЕЛЕЗН/i, /железн|temir\s*yo/i],
  [/ОТСЫПК\S*\s+НАСЫП/i, /насып|отсып|nasip|ko['‘’]?tarma/i],
];
export function aytilmaganShart(nom: string, tavsif: string): boolean {
  return AYTILMAGAN_SHART.some(([n, t]) => n.test(nom) && !t.test(tavsif));
}
/** Collections for special structures; a building work never lands there unless the estimator asked for it. */
export const MAXSUS_TOPLAM = new Set(['E29', 'E30', 'E31', 'E35', 'E37', 'E42']);
/** Numbers that distinguish norms (bucket 0,5 м3, soil group 2, 380 мм) taken from the user's own description. */
export function tavsifSonlari(tavsif: string | null | undefined): string[] {
  return [...new Set((tavsif ?? '').match(/\d+(?:[.,]\d+)?/g) ?? [])].map(s => s.replace('.', ',')).slice(0, 6);
}
const son = (s: string) => Number(s.replace(',', '.'));
/**
 * Distance bands of transport norms («СВ. 4,5 ДО 5,0 КМ»): true when the band holds the distance the user stated ("5 км"),
 * false for another band, null when the norm or the description has no distance. Production run 2026-10-16: "5 км" got
 * С310-2023 (9,5–10 км) — "5" never matched "5,0" and the per-table cap hid the right band.
 */
function masofaQiymati(izoh: string): number | null {
  const d = /(\d+(?:[.,]\d+)?)\s*(?:км|km)(?![a-zа-я])/i.exec(izoh);
  return d ? son(d[1]) : null;
}

function masofagaMos(nom: string, x: number | null): boolean | null {
  if (x === null) return null;
  const r = /(?:СВ\.?\s*(\d+(?:[.,]\d+)?)\s*)?ДО\s*(\d+(?:[.,]\d+)?)\s*КМ/i.exec(nom);
  if (!r) return null;
  const a = r[1] ? son(r[1]) : 0, b = son(r[2]);
  return x > a && x <= b;
}

export function masofaOraligi(nom: string, izoh: string): boolean | null {
  return masofagaMos(nom, masofaQiymati(izoh));
}
function bm25Nomzodlar(k: AiKatalog, x: IshIndeksi, ish: Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string }, limit: number): TanlovNomzodi[] {
  const hint = new Set(ish.toplam ?? []);
  const direct = ish.qidiruv.filter(q => KOD.test(q.trim())).flatMap(q => k.search(q.trim(), 0).rows.slice(0, 3));
  const matnli = ish.qidiruv.filter(q => !KOD.test(q.trim()));
  // The model's phrase plus the description's numbers: "…экскаваторами" + "0,5 2" reaches "КОВШОМ 0,5 … ГРУППА ГРУНТОВ 2".
  const sonlar = tavsifSonlari(ish.tavsif);
  // Two rankings merged by turns — the plain phrases (the base norm) and phrase + numbers (the exact variant) — so the numbers
  // never crowd out the base norm ("380" alone pulled only facing-brick walls).
  const asosiy = x.idx.qidir(matnli, 150), sonli = sonlar.length && matnli[0] ? x.idx.qidir([`${matnli[0]} ${sonlar.join(' ')}`], 150) : [];
  const birga: typeof asosiy = [], korilgan = new Set<number>();
  for (let i = 0; i < Math.max(asosiy.length, sonli.length); i++)
    for (const h of [sonli[i], asosiy[i]]) if (h && !korilgan.has(h.id)) { korilgan.add(h.id); birga.push({ ...h, ball: 1000 - birga.length }); }
  // Special-purpose collections (tunnels, bridges, airfields, mining, hydro, shore protection) only when the model named them.
  const maxsusRuxsat = (c: string | null | undefined) => !c || !MAXSUS_TOPLAM.has(c.replace(/^Е/, 'E')) || hint.has(c.replace(/^Е/, 'E'));
  const izoh = `${ish.tavsif ?? ''} ${ish.qidiruv.join(' ')}`;
  const scored = birga.filter(h => maxsusRuxsat(x.works[h.id].collection) && !aytilmaganShart(x.works[h.id].name ?? '', izoh)).map(h => {
    const w = x.works[h.id];
    const mos = birlikMos(k, w, ish.birlik);
    return { w, mos, s: h.ball * (mos === true ? 1.15 : 1) * (w.collection && hint.has(w.collection.replace(/^Е/, 'E')) ? 1.3 : 1) };
  }).filter(r => r.mos !== false).sort((a, b) => b.s - a.s);
  // A stated distance picks its band of every transport table found, even when the band itself was not among the hits.
  const bandJadval = new Set(scored.filter(r => masofaOraligi(r.w.name ?? '', izoh) !== null).map(r => r.w.tableCode).filter(Boolean));
  const bandlar = bandJadval.size ? x.works.filter(w => w.tableCode && bandJadval.has(w.tableCode) && masofaOraligi(w.name ?? '', izoh) === true) : [];
  const perTable = new Map<string, number>(), out: NormWork[] = [...direct, ...bandlar.filter(w => !direct.some(d => d.id === w.id))];
  for (const w of bandlar) perTable.set(w.tableCode!, (perTable.get(w.tableCode!) ?? 0) + 1);
  for (const r of scored) {
    if (out.length >= limit) break;
    if (out.some(w => w.id === r.w.id)) continue;
    if (bandlar.length && masofaOraligi(r.w.name ?? '', izoh) === false) continue;
    const t = r.w.tableCode ?? r.w.id;
    const n = perTable.get(t) ?? 0;
    if (n >= 3) continue;
    perTable.set(t, n + 1); out.push(r.w);
  }
  return out.slice(0, limit).map(w => ({ id: w.id, kod: w.code, nom: w.name ?? '', birlik: workMeasure(k, w.unitCode),
    jadval: k.tableLabel(w.id), toplam: k.collectionTitle?.(w.collection) ?? w.collection ?? null }));
}
export type TanlanganIsh = { workId: string; kod: string; nom: string; birlik: string | null; sabab: string; qolda?: boolean;
  /** The norm variant rests on an assumed condition (soil group, bucket, distance …) — needs the user's yes. */
  taxmin?: boolean };
/** Owner 2026-10-16: "nimadir mujmal bo'lsa hammasini foydalanuvchidan so'rab tasdiqlatib olishi kerak". */
export const tasdiqKerak = (i: Pick<AiIsh, 'taxmin' | 'tanlangan' | 'tasdiqlandi'>) => !i.tasdiqlandi && !!(i.taxmin || (i.tanlangan?.taxmin && !i.tanlangan.qolda));
export type AiIsh = IshNiyati & { nomzodlar: TanlovNomzodi[]; tanlangan: TanlanganIsh | null; hajm: { qiymat: string; ifoda: string } | null; hajmXato: string | null;
  /** The estimator confirmed this installation is a separate position (not inside the composite norm). */
  takrorTasdiq?: boolean;
  /** The user confirmed the model's assumptions (condition, helper numbers, norm variant). */
  tasdiqlandi?: boolean };

const BIRLIK_KALIT: Record<Birlik, string> = { м3: 'М3', м2: 'М2', м: 'М', т: 'Т', кг: 'КГ', шт: 'ШТ', компл: 'КОМПЛ' };
/** Explicit operator search over the catalogue's paginated index, independent of the AI shortlist. */
export function katalogSahifasi(k: AiKatalog, query: string, page: number): { rows: TanlovNomzodi[]; total: number; hasNext: boolean; manoBoyicha?: boolean } {
  const result = k.search(query.trim(), page);
  if (!result.total && query.trim()) {
    // No literal match ("бетонирование ленточного фундамента" vs "УСТРОЙСТВО ЛЕНТОЧНЫХ ФУНДАМЕНТОВ") → closest by meaning.
    const rows = manoBoyichaIshlar(k, query, 75);
    const part = rows.slice(page * 25, (page + 1) * 25);
    return { rows: part, total: rows.length, hasNext: rows.length > (page + 1) * 25, manoBoyicha: true };
  }
  return { total: result.total, hasNext: result.rows.length > 0 && k.search(query.trim(), page + 1).rows.length > 0,
    rows: result.rows.map(w => ({ id: w.id, kod: w.code, nom: w.name ?? '', birlik: workMeasure(k, w.unitCode) })) };
}
/** Ranked (BM25) works for free text; empty when the catalogue has no full work list. */
export function manoBoyichaIshlar(k: AiKatalog, query: string, limit = 25): TanlovNomzodi[] {
  const x = ishIndeksi(k);
  if (!x) return [];
  return x.idx.qidir([query], limit).map(h => x.works[h.id]).map(w => ({ id: w.id, kod: w.code, nom: w.name ?? '', birlik: workMeasure(k, w.unitCode),
    jadval: k.tableLabel(w.id), toplam: k.collectionTitle?.(w.collection) ?? w.collection ?? null }));
}
/** Base unit of a normative work unit ("100 М3" → "М3"), or null if the catalogue did not observe it. */
export function ishAsosBirligi(k: Pick<AiKatalog, 'unit' | 'sourceBasis'>, unitCode: string | null): string | null {
  const basis = catalogueBasis(k, unitCode);
  return basis.unitLabel && basis.scale && Number(basis.scale) > 0 ? unitKey(basis.unitLabel) : null;
}
export function birlikMos(k: Pick<AiKatalog, 'unit' | 'sourceBasis'>, w: NormWork, b: Birlik): boolean | null {
  const base = ishAsosBirligi(k, w.unitCode);
  return base == null ? null : base === BIRLIK_KALIT[b];
}

// ------------------------------------------------------------------------------------------------------------------
// Norm matching pipeline (lib/smeta-ai/norm-moslash): BM25 retrieval + strict unit filter + evidence re-rank + calibrated
// confidence. `nomzodlarTop` now returns the <= 20 evidence-ranked shortlist (the LLM reranks only these, only for lines
// the pipeline is unsure about); `avtoTanlov` is the line's own decision (auto-select / ≤ 3 candidates / "mos topilmadi").
// ------------------------------------------------------------------------------------------------------------------
const MOSLASH = new WeakMap<object, NormMoslash>();
/** One pipeline per catalogue revision (≈ 2 s to build for 48 000 works): never rebuilt per line. */
export function moslashOl(k: MoslashKatalog): NormMoslash | null {
  if (!k.allWorks) return null;
  let x = MOSLASH.get(k);
  if (!x) {
    x = new NormMoslash({ allWorks: () => k.allWorks!(), tableLabel: id => k.tableLabel(id), collectionTitle: k.collectionTitle ? c => k.collectionTitle!(c) : undefined });
    MOSLASH.set(k, x);
  }
  return x;
}
const TOPLAM_KOD = /^([EЕЦУ]\d+)-/i;
/** Collections ("Е06") of the works already chosen in the same section: they steer the next lines of that section. */
export function qoshniToplamlar(ish: Pick<AiIsh, 'id' | 'bolim'>, boshqalar: readonly QoshniIsh[]): string[] {
  return boshqalar.filter(o => o.id !== ish.id && o.bolim === ish.bolim && o.tanlangan).map(o => TOPLAM_KOD.exec(o.tanlangan!.kod)?.[1]).filter((c): c is string => !!c);
}
export type AvtoNatija = { nomzodlar: TanlovNomzodi[]; avto: TanlanganIsh | null; holat: 'AVTO' | 'TEKSHIRISH' | 'TOPILMADI' | 'KOD'; ms: number; kodTekshirish?: true };

/** The text company memory is keyed on: the line's own normative phrase (the same text avtoTanlov searches with). */
export const xotiraMatni = (ish: Pick<IshNiyati, 'qidiruv'> & { tavsif?: string }): string => ish.qidiruv.find(q => !KOD.test(q.trim())) ?? ish.tavsif ?? '';
export const tajribaKerak = (ish: IshMoslashSorovi): boolean =>
  ish.qidiruv.length ? ish.qidiruv.some(q => !KOD.test(q.trim())) : !!ish.tavsif?.trim();

const toNomzod =(n: MoslashNomzod): TanlovNomzodi => ({ id: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, jadval: n.jadval, toplam: n.toplam, ishonch: n.ishonch });

export function avtoTanlov(k: MoslashKatalog, ish: IshMoslashSorovi, boshqalar: readonly QoshniIsh[] = [], limit = 20, xotira: Xotira | null = null, tajriba?: TajribaIndeks | null): AvtoNatija | null {
  if (!k.allWorks) return null;
  const t0 = performance.now();
  const izoh = ish.tavsif?.trim() || ish.qidiruv.join(' ');
  const masofa = masofaQiymati(izoh);
  const codeQueries = new Set(ish.qidiruv.filter(q => KOD.test(q.trim())).map(kodKalit).filter((code): code is string => code != null));
  const exact = new Map([...codeQueries].flatMap(q => exactWorkIndex(k).get(q) ?? []).map(w => [w.id, w]));
  if (exact.size) {
    const compatible = [...exact.values()].map(w => ({ w, unitMatch: birlikMos(k, w, ish.birlik) }))
      .filter(({ w, unitMatch }) => unitMatch !== false && masofagaMos(w.name ?? '', masofa) !== false);
    const candidates: TanlovNomzodi[] = compatible.slice(0, limit).map(({ w, unitMatch }) => ({ id: w.id, kod: w.code, nom: w.name ?? '',
      birlik: workMeasure(k, w.unitCode), jadval: k.tableLabel(w.id), toplam: k.collectionTitle?.(w.collection) ?? w.collection ?? null,
      ishonch: codeQueries.size === 1 && exact.size === 1 && unitMatch === true && w.name?.trim() ? 0.99 : 0.5 }));
    const only = candidates[0];
    const avto = only?.ishonch === 0.99 ? { workId: only.id, kod: only.kod, nom: only.nom, birlik: only.birlik, sabab: 'shifr bo‘yicha aniq topildi' } : null;
    return { nomzodlar: candidates, avto, holat: avto ? 'KOD' : candidates.length ? 'TEKSHIRISH' : 'TOPILMADI',
      ...(!avto && { kodTekshirish: true }), ms: Math.round((performance.now() - t0) * 100) / 100 };
  }
  const matnli = ish.qidiruv.filter(q => !KOD.test(q.trim()));
  if (codeQueries.size && !matnli.length) return { nomzodlar: [], avto: null, holat: 'TOPILMADI', kodTekshirish: true, ms: Math.round((performance.now() - t0) * 100) / 100 };
  const nm = moslashOl(k)!;
  const sonlar = tavsifSonlari(ish.tavsif);
  const hint = new Set((ish.toplam ?? []).map(c => c.replace(/^Е/, 'E')));
  const allowed = (work: NormWork, collection: string) => (!MAXSUS_TOPLAM.has(collection) || hint.has(collection))
    && masofagaMos(work.name ?? '', masofa) !== false && !aytilmaganShart(work.name ?? '', izoh);
  const nom = matnli[0] ?? ish.tavsif ?? '';
  const kont0 = nm.kontekst({ nom, birlik: ish.birlik, xotira, tajriba, bolim: ish.bolim ? [ish.bolim] : [], tavsif: ish.tavsif ?? null, sonlarMatn: ish.tavsif ?? null,
    qoshni: ish.id ? qoshniToplamlar({ id: ish.id, bolim: ish.bolim ?? '' }, boshqalar) : [],
    qoshimcha: [...matnli.slice(1), ...(sonlar.length && matnli[0] ? [`${matnli[0]} ${sonlar.join(' ')}`] : [])] }, allowed);
  // Second retrieval inside the collections this section already uses (chosen neighbours + the heading).
  const kont = nm.kengaytir(kont0, [...kont0.qoshni.keys(), ...kont0.hint], allowed);
  const raw = nm.rerank(kont, limit);
  const r = nm.natija(raw);
  const shortlist = raw.map((h): TanlovNomzodi => { const top = r.nomzodlar.find(n => n.id === h.d.w.id); return top ? toNomzod(top) : { id: h.d.w.id, kod: h.d.w.code, nom: h.d.w.name ?? '', birlik: workMeasure(k, h.d.w.unitCode),
    jadval: k.tableLabel(h.d.w.id), toplam: k.collectionTitle?.(h.d.w.collection) ?? h.d.w.collection ?? null }; });
  const ms = Math.round((performance.now() - t0) * 100) / 100;
  if (codeQueries.size) return { nomzodlar: shortlist, avto: null, holat: shortlist.length ? 'TEKSHIRISH' : 'TOPILMADI', kodTekshirish: true, ms };
  const top = r.tanlangan;
  return { nomzodlar: shortlist, holat: r.holat, ms,
    avto: top ? { workId: top.id, kod: top.kod, nom: top.nom, birlik: top.birlik, sabab: `tizim tanlovi (ishonch ${Math.round(top.ishonch * 100)}%; ${top.sabab.join(', ') || 'nom bo‘yicha eng yaqin'}) — tekshiring` } : null };
}

/**
 * ≤ 3 candidates for the user (the chosen one first), each with its confidence; empty when nothing fits ("mos topilmadi").
 * Used after the LLM step so the picker never shows 15 variants.
 */
export function kichikNomzodlar(ish: Pick<AiIsh, 'nomzodlar' | 'tanlangan'>, max = 3): TanlovNomzodi[] {
  const chosen = ish.tanlangan ? ish.nomzodlar.find(n => n.id === ish.tanlangan!.workId) : null;
  const rest = ish.nomzodlar.filter(n => n.id !== chosen?.id && (n.ishonch != null || n.shnq));
  return [...(chosen ? [chosen] : []), ...rest].slice(0, max);
}

/** Search with the model's normative phrases (pipeline above; the older lexical path remains for catalogues without a work list). */
export function nomzodlarTop(k: AiKatalog, ish: Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string; id?: string; bolim?: string }, limit = 20, boshqalar: readonly AiIsh[] = []): TanlovNomzodi[] {
  const r = avtoTanlov(k, ish, boshqalar, limit);
  return r ? r.nomzodlar : nomzodlarTopEski(k, ish, Math.min(limit, 15));
}

/** The previous candidate step (BM25 + 15 variants); kept as the eval baseline and as the fallback. */
export function nomzodlarTopEski(k: AiKatalog, ish: Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string }, limit = 15): TanlovNomzodi[] {
  const x = ishIndeksi(k);
  if (x) return bm25Nomzodlar(k, x, ish, limit);
  const found = new Map<string, NormWork>();
  const tryQ = (q: string) => { if (found.size >= 40) return; for (const w of k.search(q, 0).rows.slice(0, 15)) if (!found.has(w.id)) found.set(w.id, w); };
  for (const q of ish.qidiruv) {
    tryQ(q);
    const words = q.toLowerCase().split(/\s+/).filter(x => x.length >= 4);
    const stems = words.map(x => x.slice(0, Math.max(4, x.length - 3)));
    if (stems.length) tryQ(stems.join(' '));
    if (stems.length > 2) tryQ(stems.slice(0, 2).join(' '));
    // Normative wording differs from everyday wording ("бетонирование ленточных фундаментов" vs
    // "устройство железобетонных фундаментов"): fall back to ranked any-stem search.
    if (found.size < 5 && k.searchAny) for (const w of k.searchAny(stems, 25, 2)) if (!found.has(w.id)) found.set(w.id, w);
  }
  const allStems = [...new Set(ish.qidiruv.flatMap(q => q.toLowerCase().split(/\s+/).filter(x => x.length >= 4).map(x => x.slice(0, Math.max(4, x.length - 3)))))];
  const hits = (w: NormWork) => { const n = (w.name ?? '').toLowerCase(); return allStems.filter(st => n.includes(st)).length; };
  const ranked = [...found.values()].map(w => ({ w, mos: birlikMos(k, w, ish.birlik), h: hits(w) }))
    .filter(x => x.mos !== false)                     // a known different unit is never offered
    .sort((a, b) => Number(b.mos === true) - Number(a.mos === true) || b.h - a.h);
  return ranked.slice(0, limit).map(({ w }) => ({ id: w.id, kod: w.code, nom: w.name ?? '', birlik: workMeasure(k, w.unitCode) }));
}

/** System pick when the model declines: the top candidate only if it covers every stem of the first search phrase. */
export function tizimTanlovi(ish: Pick<AiIsh, 'qidiruv' | 'nomzodlar'>): TanlanganIsh | null {
  const top = ish.nomzodlar[0];
  if (!top || !ish.qidiruv[0]) return null;
  const stems = ish.qidiruv[0].toLowerCase().split(/\s+/).filter(x => x.length >= 4).map(x => x.slice(0, Math.max(4, x.length - 3)));
  const name = top.nom.toLowerCase();
  // The action must lead the name ("армирование колонн" ≠ "монтаж анкерных колонн ... армирования"; бетонирование ≠ обетонирование).
  // The leading action must match; most of the other stems are enough (every stem rejected good variants with other wording).
  return stems.length && name.startsWith(stems[0]) && stems.filter(st => name.includes(st)).length * 2 >= stems.length ? { workId: top.id, kod: top.kod, nom: top.nom, birlik: top.birlik, sabab: 'tizim tanlovi (nom bo‘yicha eng yaqin) — tekshiring' } : null;
}

export function tanlovSorovi(ish: AiIsh, related: AiIsh[] = []): TanlovSorovi {
  const context = related.filter(i => i.id !== ish.id && i.bolim === ish.bolim).map(i => `${i.tavsif}${i.material ? ` (${i.material})` : ''}`).join('; ');
  return { id: ish.id, tavsif: `${ish.tavsif}${ish.material ? ` (${ish.material})` : ''}${context ? `; Shu bo‘limdagi ishlar: ${context}` : ''}`.slice(0, 1200), birlik: ish.birlik, material: ish.material, nomzodlar: ish.nomzodlar,
    qidiruv: ish.qidiruv.slice(0, 3) };
}

/** Reject explicit construction/context contradictions, even when the units happen to match. */
export function tanlovZidmi(ish: AiIsh, n: TanlovNomzodi, related: AiIsh[]): boolean {
  const section = [ish, ...related.filter(i => i.bolim === ish.bolim)];
  const context = section.map(i => `${i.tavsif} ${i.material ?? ''}`).join(' ');
  if (/fundament|фундамент/i.test(context)) {
    if (/МОСТ|МОСТОВ/i.test(n.nom) && !/ko[‘'’]?prik|bridge|мост/i.test(context)) return true;
    if (/КОТЛОВ(?:[^А-ЯЁ]|$)|ТРУБОПРОВОД/i.test(n.nom) && !/qozon|boiler|кот[её]л|truboprovod|трубопровод|quvur/i.test(context)) return true;
  }
  return /фундамент|fundament/i.test(ish.tavsif) && /ФУНДАМЕНТОВ БЕТОННЫХ/i.test(n.nom)
    && related.some(i => i.bolim === ish.bolim && /арматур|armatur/i.test(`${i.tavsif} ${i.material ?? ''}`));
}

/** Merge the model's updated intents with what the user already decided (chosen work, manual edits). */
export function birlashtir(eski: AiIsh[], yangi: IshNiyati[]): AiIsh[] {
  const by = new Map(eski.map(i => [i.id, i]));
  const merged = yangi.map(n => {
    const o = by.get(n.id);
    const same = o && o.tavsif === n.tavsif && o.birlik === n.birlik && o.material === n.material && JSON.stringify(o.qidiruv) === JSON.stringify(n.qidiruv);
    let hajm: AiIsh['hajm'] = null, hajmXato: string | null = null;
    if (n.hajmIfoda) { try { hajm = ifodaHisobla(n.hajmIfoda); } catch (e) { hajmXato = e instanceof Error ? e.message : 'IFODA_NOTOGRI'; } }
    // A confirmation survives only while the assumption itself is unchanged.
    return { ...n, nomzodlar: same ? o!.nomzodlar : [], tanlangan: same ? o!.tanlangan : null, hajm, hajmXato,
      ...(o?.tasdiqlandi && same && (o.taxmin ?? null) === (n.taxmin ?? null) ? { tasdiqlandi: true } : {}) };
  });
  return merged.map(i => i.tanlangan && !i.tanlangan.qolda && tanlovZidmi(i, { ...i.tanlangan, id: i.tanlangan.workId }, merged) ? { ...i, tanlangan: null } : i);
}

export type QoshishNatija = { commands: StudioCommand[]; qoshildi: string[]; otkazildi: Array<{ id: string; sabab: string }> };

/** Source facts and model reasoning stay distinct; legal validity requires a reviewed edition. */
export function tanlovDalili(ish: AiIsh, k: AiKatalog): string | null {
  const n = ish.tanlangan;
  if (!n) return null;
  const shnq = ish.nomzodlar.find(candidate => candidate.id === n.workId)?.shnq;
  return [`Katalog: ${k.manifest.revision}; norma: ${n.kod}; birlik: ${n.birlik ?? 'noma’lum'}.`,
    ...(shnq ? [`ShNQ: ${shnq.code}, ${shnq.table}${shnq.page ? `, PDF ${shnq.page}` : ''}.`] : []),
    `Ish: ${n.nom}. Qidiruv: ${ish.qidiruv.join('; ')}.`,
    ish.material ? `Talab qilingan material: ${ish.material}.` : 'Material xarakteristikasi ko‘rsatilmagan.',
    n.sabab ? `Tanlash sababi: ${n.sabab}.` : 'Tanlash sababi berilmagan — qo‘lda tekshiring.',
    'Nashr amaldaligi va ish sharoitlari alohida tekshiriladi.'].join('\n');
}

/** Build ONE batch: missing sections, then every ready work with a frozen catalogue snapshot. */
export async function smetagaQoshish(doc: EstimateDoc, ishlar: AiIsh[], k: AiKatalog, newId: () => string): Promise<QoshishNatija> {
  const commands: StudioCommand[] = [], qoshildi: string[] = [], otkazildi: QoshishNatija['otkazildi'] = [];
  const overlaps = includedWorkReviews(ishlar, doc);
  const sectionByName = new Map<string, string>();
  for (const s of Object.values(doc.sections)) sectionByName.set(s.name.trim().toLowerCase(), s.id);
  for (let ish of ishlar) {
    const overlap = overlaps.get(ish.id);
    if (overlap) { otkazildi.push({ id: ish.id, sabab: `Norma tarkibi bilan takrorlanish xavfi: ${overlap.code}; ${overlap.document}, ${overlap.page}-sahifa — alohida ish hajmi va qo‘llanishini tekshiring` }); continue; }
    if (!ish.tanlangan) { otkazildi.push({ id: ish.id, sabab: 'Normativ ish tanlanmagan' }); continue; }
    if (!ish.tanlangan.qolda && tanlovZidmi(ish, { ...ish.tanlangan, id: ish.tanlangan.workId }, ishlar)) { otkazildi.push({ id: ish.id, sabab: 'Norma konstruksiya yoki shu bo‘limdagi ishlarga zid — normaning qo‘llanishini tekshiring' }); continue; }
    if (!ish.hajm) { otkazildi.push({ id: ish.id, sabab: ish.hajmXato ? 'Hajm formulasi noto‘g‘ri' : 'Hajm aniqlanmagan' }); continue; }
    if (tasdiqKerak(ish)) { otkazildi.push({ id: ish.id, sabab: 'AI taxmini tasdiqlanmagan — «Ha, to‘g‘ri» ni bosing yoki to‘g‘risini yozing' }); continue; }
    try {
      await k.load(ish.tanlangan.workId);
      const snap = snapshotWork(k, ish.tanlangan.workId, k.manifest.revision, k.tableLabel(ish.tanlangan.workId));
      if (ishAsosBirligi(k, snap.source.unitCode) == null) { otkazildi.push({ id: ish.id, sabab: 'Norma birligi yoki masshtabi isbotlanmagan' }); continue; }
      const basis = catalogueBasis(k, snap.source.unitCode);
      // Physical quantity must be in the work's base unit (м3 for a "100 м3" norm); otherwise ask, never convert silently.
      if (basis.unitLabel && unitKey(basis.unitLabel) !== BIRLIK_KALIT[ish.birlik]) { otkazildi.push({ id: ish.id, sabab: `Birlik mos emas: hajm ${ish.birlik}, norma ${basis.unitLabel}` }); continue; }
      const nomi = ish.bolim.trim() || 'Asosiy';
      let sectionId = sectionByName.get(nomi.toLowerCase());
      if (!sectionId) { sectionId = newId(); sectionByName.set(nomi.toLowerCase(), sectionId); commands.push({ type: 'ADD_SECTION', sectionId, parentId: null, name: nomi }); }
      const occurrenceId = newId();
      commands.push({ type: 'ADD_OCCURRENCE', occurrenceId, sectionId, source: snap.source, recipe: snap.recipe, quantity: ish.hajm.qiymat, basis, material: ish.material ?? null, ...(ish.minus ? { minus: true } : {}) });
      // A thickness-change position: the difference is the coefficient the model computed from the user's numbers (accepted).
      const tuzatish = /ИЗМЕНЕНИ\S*\s+ТОЛЩИН/i.test(snap.source.name ?? '');
      // Coefficients travel as PROPOSALS: visible on the work, applied only when the operator accepts them.
      // Thickness-change position without the difference coefficient: computed from the user's numbers and the norm's step
      // ("на каждый 1 мм" / "на каждые 5 мм"); never invented — both numbers must be stated.
      if (tuzatish && !ish.koeffitsientlar?.some(k => /толщин/i.test(k.nom))) {
        const qm = /НА\s+КАЖД\S*\s+(?:(\d+(?:[.,]\d+)?)\s*)?ММ/i.exec(snap.source.name ?? '');
        const qadam = qm ? Number((qm[1] ?? '1').replace(',', '.')) : 0;
        const farq = Number((/(\d+(?:[.,]\d+)?)\s*(?:мм|mm)/i.exec(ish.tavsif)?.[1] ?? '').replace(',', '.'));
        if (qadam > 0 && farq > 0 && farq / qadam <= 100) ish = { ...ish, koeffitsientlar: [...(ish.koeffitsientlar ?? []), { nom: `Изменение толщины на ${String(farq).replace('.', ',')} мм`,
          qiymat: String(Math.round((farq / qadam) * 1e6) / 1e6), qollanish: 'ALL', asos: `норма на каждые ${qadam} мм; изменение толщины ${farq} мм (по описанию работы)` }] };
      }
      if (ish.koeffitsientlar?.length) commands.push({ type: 'SET_COEFFICIENTS', occurrenceId, coefficients: ish.koeffitsientlar.map((k, i) => ({
        id: `ai${i + 1}`, name: k.nom, value: k.qiymat, scope: k.qollanish, evidence: k.asos, origin: 'AI' as const, accepted: tuzatish && /толщин/i.test(k.nom) })) });
      qoshildi.push(ish.id);
    } catch (e) {
      otkazildi.push({ id: ish.id, sabab: e instanceof Error && e.message === 'WORK_AMBIGUOUS' ? 'Bir shifrga ikki ish mos — qo‘lda tanlang' : e instanceof Error && e.message === 'NORM_RECIPE_MISSING' ? 'Manbada resurs tarkibi yo‘q — bu norma hisobga qo‘shilmadi' : 'Katalog ishi yuklanmadi' });
    }
  }
  return { commands, qoshildi, otkazildi };
}

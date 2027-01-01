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
import { NormMoslash, birlikAsoslari, birlikMosmi, normMatni, type MoslashNomzod } from './norm-moslash';
import { nomalumFel } from './norm-ozbekcha';
import type { Xotira } from './norm-xotira';
import type { TajribaIndeks } from './tajriba-qidir';
import { kodKalit } from './resurs-kalit';
import { QATOR_SOZLAMA, qatorEngKop, qatorSanoqlari, qatorTajribaSababi, qatorTartibla, type QatorSanoq, type QatorSozlama } from './qator-tajriba';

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
export type IshMoslashSorovi = Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string; id?: string; bolim?: string; hajmIfoda?: string | null;
  /** Unit text for the filter when it is wider than `birlik`: «м, км» (one dimension), '' = the document has no unit. */ birlikMatn?: string };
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
  // Tiling / cladding IS the work when the user says kafel, plitka, keramogranit… (intent eval 2026-12-03: «20 m² kafel» lost every tiling norm).
  [/ОБЛИЦОВК|ЛИЦЕВ/i, /облиц|лицев|lits|fasad|qoplama|kafel|кафел|plit|плит|keramogranit|керамогранит|marmar|mramor|мрамор|granit|гранит|gipsokarton|гипсокартон|panel|панел/i],
  [/СЕЙСМИЧ/i, /сейсм|seysm/i],
  [/ОБЛЕГЧЕНН/i, /облегч|yengillash/i],
  // A machine brand in the norm name («бульдозерами Б-10М», «KOMATSU», «Салар 50») only when the user named that machine.
  [/КОМАТСУ|OMATSU|САЛАР|ЧЕТРА|ATLAS|VOLVO|HITACHI|LIEBHER|HYUNDAI|CATERPILLAR|JCB|WIRTGEN|Б-10М|СУПЕР-\d/i, /komatsu|коматсу|salar|салар|chetra|четра|atlas|volvo|hitachi|liebher|hyundai|caterpillar|jcb|wirtgen|b-?10|б-?10|super|супер/i],
  [/МЕРЗЛ/i, /мерзл|muzla/i],
  [/С\s+КРЕПЛЕНИ/i, /крепл|krepl|mahkamla/i],
  [/ТЕПЛОИЗОЛЯЦ|УТЕПЛ/i, /тепло|утепл|utepl|issiqlik|izolyats|paxta|пахта|vata|вата|penoplast|пенопласт/i],
  [/ВОЗДУШН\S*\s+ПРОСЛОЙК|КОЛОДЦЕВ/i, /прослой|колодц|bo['‘’]?shliq/i],
  // Production run 2026-10-16 (Amfiteatr): hand excavation got the conveyor norm E1-2-64, soil haulage the embankment norm E1-2-19.
  [/ТРАНСПОРТЕР|КОНВЕЙЕР/i, /транспортер|конвейер|transporter|konveyer/i],
  [/С\s+ПОДЪЕМОМ\s+КРАН/i, /кран|kran/i],
  [/ОТБОЙН\S*\s+МОЛОТК/i, /отбойн|молотк|bolg['‘’]?a/i],
  [/ДЕЙСТВУЮЩ\S*\s+ЖЕЛЕЗН/i, /железн|temir\s*yo/i],
  [/ОТСЫПК\S*\s+НАСЫП/i, /насып|отсып|nasip|ko['‘’]?tarma/i],
];
const matnliIboralar = (q: readonly string[]) => q.filter(x => !KOD.test(x.trim())).join(' ');
export function aytilmaganShart(nom: string, tavsif: string): boolean {
  // «без облицовки», «без креплений» deny the condition: only what the norm adds counts.
  const bor = nom.replace(/(?:^|[\s(,.;:])БЕЗ\s+[^\s,.;:()]+/giu, ' ');
  return AYTILMAGAN_SHART.some(([n, t]) => n.test(bor) && !t.test(tavsif));
}
/** Collections for special structures; a building work never lands there unless the estimator asked for it. */
export const MAXSUS_TOPLAM = new Set(['E29', 'E30', 'E31', 'E35', 'E37', 'E42']);
/** Numbers that distinguish norms (bucket 0,5 м3, soil group 2, 380 мм) taken from the user's own description. */
export function tavsifSonlari(tavsif: string | null | undefined, hajmIfoda?: string | null): string[] {
  return [...new Set(parametrMatni(tavsif, hajmIfoda).match(/\d+(?:[.,]\d+)?/g) ?? [])].map(s => s.replace('.', ',')).slice(0, 6);
}
/** Number + unit of an amount of work (area, volume, mass, count), not of a norm parameter. Thickness / diameter / depth stay. */
const MIQDOR = /(\d+(?:[.,]\d+)?)\s*(?:(?:kv|кв)\.?\s*(?:m|м|metr|метр)\w*|(?:m|м)\s*[²³23](?![\p{L}\d])|(?:kub|куб)\w*|(?:tonna|тонн)\w*|(?:t|т)(?![\p{L}\d])|ta(?![\p{L}\d])|dona\w*|шт\w*|(?:ga|га)(?![\p{L}\d]))/giu;
/**
 * The description without the quantity of work: «20 m² kafel» must not pull «подливка толщиной 20 мм», «32 m²» — «32-проводных»
 * (intent eval 2026-12-03: 9 of 35 everyday requests went to a wrong table only because the amount was read as a parameter).
 * Numbers of the quantity formula are dropped too («quvur 30 metr» with hajmIfoda «30»).
 */
export function parametrMatni(tavsif: string | null | undefined, hajmIfoda?: string | null): string {
  let s = (tavsif ?? '').replace(MIQDOR, ' ');
  const formula = new Set((hajmIfoda ?? '').match(/\d+(?:[.,]\d+)?/g)?.map(x => x.replace('.', ',')) ?? []);
  if (formula.size) s = s.replace(/\d+(?:[.,]\d+)?/g, x => (formula.has(x.replace('.', ',')) ? ' ' : x));
  return s.replace(/\s{2,}/g, ' ').trim();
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

/**
 * Volume bands of excavation norms («в котлованах объемом до 500 м3», «от 1000 до 3000 м3»): false when the quantity of the work is
 * outside the band, null when the norm has no band or the quantity is unknown (intent eval: a 120 м3 pit got the 1000–3000 м3 table).
 */
export function hajmgaMos(nom: string, hajm: number | null): boolean | null {
  if (hajm == null || !Number.isFinite(hajm)) return null;
  const m = /ОБЪЕ\s?МОМ\s+(ДО|БОЛЕЕ|СВЫШЕ|ОТ)\s+(\d[\d ]*(?:[.,]\d+)?)\s*(?:М3\s*)?(?:ДО\s+(\d[\d ]*(?:[.,]\d+)?))?/iu.exec(nom.replace(/[–—-]/g, ' '));
  if (!m) return null;
  const n = (x: string) => Number(x.replace(/\s/g, '').replace(',', '.'));
  const kalit = m[1].toUpperCase(), a = n(m[2]), b = m[3] ? n(m[3]) : null;
  if (kalit === 'ДО') return hajm <= a;
  if (b != null) return hajm > a && hajm <= b;
  return hajm > a;
}
/** The quantity of the work in its physical unit: the formula when given, else «120 m³» / «15 kub» in the description. */
export function ishHajmi(tavsif: string | null | undefined, hajmIfoda?: string | null): number | null {
  if (hajmIfoda) { try { const v = Number(ifodaHisobla(hajmIfoda).qiymat.replace(',', '.')); return Number.isFinite(v) ? v : null; } catch { return null; } }
  const m = /(\d+(?:[.,]\d+)?)\s*(?:(?:m|м)\s*[³3](?![\p{L}\d])|(?:kub|куб)\p{L}*)/iu.exec(tavsif ?? '');
  return m ? Number(m[1].replace(',', '.')) : null;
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
function bm25Nomzodlar(k: AiKatalog, x: IshIndeksi, ish: Pick<IshNiyati, 'qidiruv' | 'birlik' | 'toplam'> & { tavsif?: string; hajmIfoda?: string | null }, limit: number): TanlovNomzodi[] {
  const hint = new Set(ish.toplam ?? []);
  const direct = ish.qidiruv.filter(q => KOD.test(q.trim())).flatMap(q => k.search(q.trim(), 0).rows.slice(0, 3));
  const matnli = ish.qidiruv.filter(q => !KOD.test(q.trim()));
  // The model's phrase plus the description's numbers: "…экскаваторами" + "0,5 2" reaches "КОВШОМ 0,5 … ГРУППА ГРУНТОВ 2".
  const sonlar = tavsifSonlari(ish.tavsif, ish.hajmIfoda);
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
  tasdiqlandi?: boolean;
  /** The norm is measured in another unit of the SAME dimension (м -> КМ, кг -> Т): exact factor from `birlik` to the norm's base unit. Set only by a caller that shows it. */
  birlikOtkazish?: { norma: string; koef: string } };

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
export type AvtoNatija = { nomzodlar: TanlovNomzodi[]; avto: TanlanganIsh | null; holat: 'AVTO' | 'TEKSHIRISH' | 'TOPILMADI' | 'KOD'; ms: number; kodTekshirish?: true;
  /** Settled table, row not stated: how often estimators used each row of the table (experience index); diagnostics + eval. */ qatorSanoq?: QatorSanoq[] };

/** The text company memory is keyed on: the line's own normative phrase (the same text avtoTanlov searches with). */
export const xotiraMatni = (ish: Pick<IshNiyati, 'qidiruv'> & { tavsif?: string }): string => ish.qidiruv.find(q => !KOD.test(q.trim())) ?? ish.tavsif ?? '';
export const tajribaKerak = (ish: IshMoslashSorovi): boolean =>
  ish.qidiruv.length ? ish.qidiruv.some(q => !KOD.test(q.trim())) : !!ish.tavsif?.trim();

const toNomzod =(n: MoslashNomzod): TanlovNomzodi => ({ id: n.id, kod: n.kod, nom: n.nom, birlik: n.birlik, jadval: n.jadval, toplam: n.toplam, ishonch: n.ishonch });

export function avtoTanlov(k: MoslashKatalog, ish: IshMoslashSorovi, boshqalar: readonly QoshniIsh[] = [], limit = 20, xotira: Xotira | null = null, tajriba?: TajribaIndeks | null, qatorSoz: QatorSozlama | false = QATOR_SOZLAMA): AvtoNatija | null {
  if (!k.allWorks) return null;
  const t0 = performance.now();
  const izoh = ish.tavsif?.trim() || ish.qidiruv.join(' ');
  const masofa = masofaQiymati(izoh);
  const codeQueries = new Set(ish.qidiruv.filter(q => KOD.test(q.trim())).map(kodKalit).filter((code): code is string => code != null));
  const exact = new Map([...codeQueries].flatMap(q => exactWorkIndex(k).get(q) ?? []).map(w => [w.id, w]));
  if (exact.size) {
    const compatible = [...exact.values()].map(w => ({ w, unitMatch: ish.birlikMatn === undefined ? birlikMos(k, w, ish.birlik) : birlikMosmi(birlikAsoslari(ish.birlikMatn), birlikAsoslari(workMeasure(k, w.unitCode))) }))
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
  const sonlar = tavsifSonlari(ish.tavsif, ish.hajmIfoda);
  const hint = new Set((ish.toplam ?? []).map(c => c.replace(/^Е/, 'E')));
  // A condition counts as stated when the user OR the model's normative phrase names it («Облицовка стен плиткой» for «kafel»).
  const shartMatni = `${izoh} ${matnliIboralar(ish.qidiruv)} ${matnli.map(normMatni).join(' ')}`;
  const hajm = ish.birlik === 'м3' ? ishHajmi(ish.tavsif, ish.hajmIfoda) : null;
  const allowed = (work: NormWork, collection: string) => (!MAXSUS_TOPLAM.has(collection) || hint.has(collection))
    && masofagaMos(work.name ?? '', masofa) !== false && hajmgaMos(work.name ?? '', hajm) !== false && !aytilmaganShart(work.name ?? '', shartMatni);
  const nom = matnli[0] ?? ish.tavsif ?? '';
  const kont0 = nm.kontekst({ nom, birlik: ish.birlikMatn ?? ish.birlik, xotira, tajriba, bolim: ish.bolim ? [ish.bolim] : [], tavsif: parametrMatni(ish.tavsif, ish.hajmIfoda) || null, sonlarMatn: parametrMatni(ish.tavsif, ish.hajmIfoda) || null,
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
  const top = r.tanlangan, fel = top ? nomalumFel(nom) : null;
  if (!top) {
    // Owner 2026-12-03: «o'zi aniq bir ishni belgilamasdan faqat variant beradi». When every real alternative is a row of the SAME
    // normative table, the work itself is settled. The ROW is the system's own decision only when the user's numbers settle it
    // (qatorAniq); otherwise the leading row is ONE proposed variant marked as an assumption — owner 2026-10-16: an assumption
    // is never added without the user's yes (one click, or switch the row). Different tables competing stay for the model / user.
    const jadval = jadvalUstun(r.nomzodlar);
    if (jadval) {
      const aniq = qatorAniq(jadval, shortlist, parametrMatni(ish.tavsif, ish.hajmIfoda));
      const jadvalNom = jadval.jadval ?? jadvalKalit(jadval.kod);
      let qatorSanoq: QatorSanoq[] | undefined;
      if (!aniq && tajriba && qatorSoz) {
        // The row is not stated: ask what estimators used for a similar wording, among the rows of THIS table only.
        const j = jadvalKalit(jadval.kod);
        const qatorlar = shortlist.filter(n => jadvalKalit(n.kod) === j);
        const sanoq = qatorSanoqlari(qatorlar, tajriba.qidir({ nom, birlik: ish.birlik, bolim: ish.bolim ? [ish.bolim] : [], qoshni: [...kont0.qoshni.keys()] }, 60));
        qatorSanoq = sanoq;
        const eng = qatorEngKop(sanoq, qatorSoz);
        // Held-out data (see PR): only a clearly dominant row beats the existing ranking; a weak majority is worse than it.
        if (eng?.ustun) {
          const tartib = qatorTartibla(shortlist, sanoq);
          const tanlov = tartib.find(n => n.kod === eng.kod) ?? jadval;
          const nomzodlar = [tanlov, ...tartib.filter(n => n !== tanlov)];
          const sabab = qatorTajribaSababi(eng.n);
          const ishonchli = eng.ustun && qatorSoz.ishonchli;
          return { nomzodlar, holat: ishonchli ? 'AVTO' : 'TEKSHIRISH', ms, qatorSanoq: sanoq, avto: { workId: tanlov.id, kod: tanlov.kod, nom: tanlov.nom, birlik: tanlov.birlik,
            ...(ishonchli
              ? { sabab: `ish turi aniq (${jadvalNom} jadvali); qator tajribadan: ${sabab} (${Math.round(eng.ulush * 100)}%)` }
              : { taxmin: true, sabab: `TAXMIN: ish turi aniq (${jadvalNom} jadvali), lekin qator (parametr) aytilmagan — ${sabab}: ${tanlov.nom.slice(0, 120)}. Tasdiqlang yoki ro‘yxatdan almashtiring` }) } };
        }
      }
      return { nomzodlar: shortlist, holat: aniq ? 'AVTO' : 'TEKSHIRISH', ms, ...(qatorSanoq && { qatorSanoq }), avto: { workId: jadval.id, kod: jadval.kod, nom: jadval.nom, birlik: jadval.birlik,
        ...(aniq
          ? { sabab: `ish turi aniq (${jadvalNom} jadvali, ishonch ${Math.round(jadval.ishonch * 100)}%); qator aytilgan parametr bo‘yicha` }
          : { taxmin: true, sabab: `TAXMIN: ish turi aniq (${jadvalNom} jadvali), lekin qator (parametr) aytilmagan — eng yaqin variant olindi: ${jadval.nom.slice(0, 120)}. Tasdiqlang yoki ro‘yxatdan almashtiring` }) } };
    }
  }
  return { nomzodlar: shortlist, holat: fel ? 'TEKSHIRISH' : r.holat, ms,
    avto: top ? { workId: top.id, kod: top.kod, nom: top.nom, birlik: top.birlik, ...(fel ? { taxmin: true } : {}), sabab: fel ? `TAXMIN: «${fel}» so‘zi lug‘atda yo‘q, ish yo‘nalishi (qurish yoki buzish) aniq emas — tekshiring` : `tizim tanlovi (ishonch ${Math.round(top.ishonch * 100)}%; ${top.sabab.join(', ') || 'nom bo‘yicha eng yaqin'}) — tekshiring` } : null };
}

/** "15-01-090-3" → "15-01-090": the normative table (the kind of work); the last part is the variant row. */
export function jadvalKalit(kod: string): string {
  const p = kod.replace(/^[EЕЦУCС]/i, '').split('-');
  return p.length >= 4 ? p.slice(0, 3).join('-') : p.slice(0, Math.max(2, p.length - 1)).join('-');
}
/** Minimum confidence of the leading row before its table counts as decided (intent eval 2026-12-03 — see niyat-eval). */
export const JADVAL_USTUN_CHEGARA = 0.3;
/** The leading candidate when all real alternatives shown are rows of its own table and its unit fits; otherwise null. */
export function jadvalUstun<T extends { kod: string; ishonch: number }>(nomzodlar: readonly T[]): T | null {
  const top = nomzodlar[0];
  if (!top || top.ishonch < JADVAL_USTUN_CHEGARA) return null;
  const j = jadvalKalit(top.kod);
  const raqib = nomzodlar.filter(n => jadvalKalit(n.kod) !== j);
  if (!raqib.length) return top;
  // Another table is shown, but far behind: the leading table still decides (armatura 65% vs 12%, gipsokarton 52% vs 8%).
  return top.ishonch >= JADVAL_USTUN_KUCHLI && raqib.every(n => n.ishonch <= top.ishonch * JADVAL_RAQIB_ULUSH) ? top : null;
}
const sonlariOl = (t: string) => new Set((t.match(/\d+(?:[.,]\d+)?/g) ?? []).map(x => x.replace('.', ',')));
/**
 * The row of a decided table is settled only by what the USER said: the numbers that tell this row from its table neighbours
 * (diameter, thickness, soil group, bucket size…) must all be in the user's own text. Real approved smetas (775 lines, 2026-12-03):
 * a table pick without this check hit the exact row only ≈54% of the time — that stays a variant for the user, never a silent add.
 */
export function qatorAniq(top: { kod: string; nom: string }, nomzodlar: readonly { kod: string; nom: string }[], foydalanuvchiMatni: string): boolean {
  const j = jadvalKalit(top.kod);
  const qoshni = nomzodlar.filter(n => n.kod !== top.kod && jadvalKalit(n.kod) === j);
  if (!qoshni.length) return false;
  const umumiy = qoshni.map(n => sonlariOl(n.nom));
  const farq = [...sonlariOl(top.nom)].filter(x => !umumiy.every(u => u.has(x)));
  if (!farq.length) return false;
  const aytilgan = sonlariOl(foydalanuvchiMatni);
  return farq.every(x => aytilgan.has(x));
}
/** A leading row this confident decides its table even with a weak competing table (≤ JADVAL_RAQIB_ULUSH of its confidence). */
export const JADVAL_USTUN_KUCHLI = 0.45;
export const JADVAL_RAQIB_ULUSH = 0.3;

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
      const otkaz = basis.unitLabel && ish.birlikOtkazish?.norma === unitKey(basis.unitLabel) ? ish.birlikOtkazish.koef : null;
      if (!otkaz && basis.unitLabel && unitKey(basis.unitLabel) !== BIRLIK_KALIT[ish.birlik]) { otkazildi.push({ id: ish.id, sabab: `Birlik mos emas: hajm ${ish.birlik}, norma ${basis.unitLabel}` }); continue; }
      const nomi = ish.bolim.trim() || 'Asosiy';
      let sectionId = sectionByName.get(nomi.toLowerCase());
      if (!sectionId) { sectionId = newId(); sectionByName.set(nomi.toLowerCase(), sectionId); commands.push({ type: 'ADD_SECTION', sectionId, parentId: null, name: nomi }); }
      const occurrenceId = newId();
      commands.push({ type: 'ADD_OCCURRENCE', occurrenceId, sectionId, source: snap.source, recipe: snap.recipe, quantity: otkaz ? ifodaHisobla(`${ish.hajm.qiymat}*${otkaz}`).qiymat : ish.hajm.qiymat, basis, material: ish.material ?? null, ...(ish.minus ? { minus: true } : {}) });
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

/**
 * t2-document-control.ts — canonical SMETA/F2/NAKOPITELNIY document-control client.
 * Reads /api/hujjat-nazorat -> Supabase (t2_workbench_v1, t2_nakopitelniy_v1,
 * t2_obyekt_yakunlash_v1, t2_smeta_ozgarish_*_v1, t2_forma3_*_v1). No Drive/Sheets/GAS.
 *
 * The SQL read model is generic; this module normalizes it to the pure-engine
 * contract in src/lib/construction-document-control (Codex-owned types) — mapping
 * requirement/document types and dropping SQL nulls from optional CertifiedLine
 * fields so "price unknown" stays unknown rather than collapsing to 0.
 */
import { useQuery } from '@tanstack/react-query';
import {
  calculateProgressValuation,
  type ConstructionDocumentControlReadModel,
  type DocumentType,
  type ProgressValuationPage,
} from '../lib/construction-document-control';
import type {
  ChangeControlCommandPort,
  ConstructionDocumentControlPort,
  ProgressValuationReadPort,
  ProjectCloseoutPort,
} from '../lib/construction-document-control/ports';

export type DocControlError = Error & { code?: string };
const toErr = (j: any, status: number): DocControlError => {
  const e = new Error((j && (j.xato || j.code)) || 'HTTP ' + status) as DocControlError;
  e.code = (j && j.code) || 'HTTP_' + status;
  return e;
};

async function get(params: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') q.set(k, String(v));
  const r = await fetch('/api/hujjat-nazorat?' + q.toString());
  const j = await r.json().catch(() => null) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!r.ok || !j || j.ok !== true) throw toErr(j, r.status);
  return j;
}
async function post(body: Record<string, unknown>) {
  const r = await fetch('/api/hujjat-nazorat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => null) as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!r.ok || !j || j.ok !== true) throw toErr(j, r.status);
  return j;
}

// ── type normalization: SQL read-model vocabulary -> pure-engine contract ──
const DOC_TYPE: Record<string, DocumentType> = {
  contract: 'contract', f2: 'f2', fakt: 'act', act: 'act', aosr: 'aosr',
  invoice: 'invoice', handover: 'handover', change_evidence: 'change_evidence',
  nakopitelniy: 'cumulative_statement', cumulative_statement: 'cumulative_statement',
  forma3: 'payment_certification', payment_certification: 'payment_certification',
};
const mapDocType = (t: string): DocumentType => DOC_TYPE[t] ?? 'act';
const mapRule = (r: string | null | undefined) =>
  r === 'forma3_unresolved' || r === 'payment_rule_unresolved' ? 'payment_rule_unresolved'
    : r === 'verified' ? 'verified' : undefined;

const dropNulls = <T extends Record<string, any>>(o: T): T => {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined) out[k] = v;
  return out as T;
};
const nullableNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Raw t2_workbench_v1 jsonb -> ConstructionDocumentControlReadModel. */
export function normalizeWorkbench(raw: any): ConstructionDocumentControlReadModel {
  const v = raw.valuation ?? {};
  return {
    projectId: String(raw.projectId ?? ''),
    objectId: String(raw.objectId ?? ''),
    projectName: raw.projectName ?? '',
    objectName: raw.objectName ?? '',
    contractId: raw.contractId != null ? String(raw.contractId) : undefined,
    currentPeriodId: raw.currentPeriodId ?? undefined,
    valuation: {
      projectId: String(v.projectId ?? raw.projectId ?? ''),
      objectId: String(v.objectId ?? raw.objectId ?? ''),
      estimateRevisionId: String(v.estimateRevisionId ?? 'rev-0'),
      currency: v.currency ?? 'UZS',
      throughPeriod: Number(v.throughPeriod ?? 0),
      lines: (v.lines ?? []).map((l: any) => ({
        lineId: String(l.lineId), sectionId: String(l.sectionId ?? 'root'),
        description: l.description ?? '', unit: l.unit ?? '',
        baselineQuantity: nullableNumber(l.baselineQuantity),
        baselineReferencePrice: nullableNumber(l.baselineReferencePrice),
      })),
      changes: (v.changes ?? []).map((c: any) => ({
        changeId: String(c.changeId), kind: c.kind, status: c.status,
        lineId: String(c.lineId ?? 'na'), revisionId: String(c.revisionId ?? 'rev-pending'),
        effectivePeriodIndex: Number(c.effectivePeriodIndex ?? 0),
        quantityDelta: Number(c.quantityDelta ?? 0),
        reason: c.reason ?? '', evidenceIds: c.evidenceIds ?? [],
        actorId: c.actorId != null ? String(c.actorId) : undefined,
      })),
      periods: (v.periods ?? []).map((p: any) => ({
        periodId: String(p.periodId), label: p.label ?? String(p.periodId),
        revisionId: String(p.revisionId ?? 'rev-0'), frozen: true as const,
        documentIds: p.documentIds ?? [],
        lines: (p.lines ?? []).map((x: any) => dropNulls({
          lineId: String(x.lineId), quantity: Number(x.quantity ?? 0),
          certifiedAmount: x.certifiedAmount, f2ValuationPrice: x.f2ValuationPrice, actualProcurementPrice: x.actualProcurementPrice,
          referencePriceSourceId: x.referencePriceSourceId, actualPriceSourceId: x.actualPriceSourceId,
        })),
      })),
    },
    requirements: (raw.requirements ?? []).map((t: any) => ({
      requirementId: String(t.requirementId), type: mapDocType(t.type), label: t.label ?? t.type,
      required: !!t.required, requiresApproved: !!t.requiresApproved, rule: mapRule(t.evidenceRule ?? t.rule),
    })),
    documents: (raw.documents ?? []).map((d: any) => dropNulls({
      documentId: String(d.documentId), objectId: String(d.objectId ?? raw.objectId),
      type: mapDocType(d.type), status: d.status,
      periodId: d.periodId, revisionId: d.revisionId, evidenceIds: d.evidenceIds,
    })),
    revisions: (raw.revisions ?? []).map((r: any) => ({
      revisionId: String(r.revisionId), kind: r.kind, status: r.status,
      actorId: r.actorId != null ? String(r.actorId) : undefined, occurredAt: r.occurredAt,
      reason: r.reason ?? '', evidenceIds: r.evidenceIds ?? [], immutable: r.immutable !== false,
    })),
  };
}

export async function hujjatNazoratModelOl(input: { obyektId: number; davr?: string | null; limit?: number }): Promise<ConstructionDocumentControlReadModel> {
  const raw = await get({ amal: 'workbench', obyekt_id: input.obyektId, davr: input.davr, limit: input.limit });
  return normalizeWorkbench(raw);
}

/** Deterministic page: calculation source and workspace source are the same result. */
export function progressValuationPage(
  model: ConstructionDocumentControlReadModel,
  q: { offset?: number; limit?: number; search?: string; sectionId?: string } = {},
): ProgressValuationPage {
  // An object without an approved F2 period is a valid empty state.  The SQL
  // contract keeps throughPeriod at 0 for JSON shape stability, but there is
  // no period for the pure engine to evaluate yet.
  const offset = Math.max(0, q.offset ?? 0);
  const limit = Math.max(1, q.limit ?? 200);
  if (model.valuation.periods.length === 0) {
    return { rows: [], totalCount: 0, query: { offset, limit, search: q.search, sectionId: q.sectionId } };
  }
  const rows = calculateProgressValuation(model.valuation).rows;
  let filtered = rows;
  if (q.search) { const s = q.search.toLowerCase(); filtered = filtered.filter(r => r.description.toLowerCase().includes(s)); }
  if (q.sectionId) filtered = filtered.filter(r => r.sectionId === q.sectionId);
  return { rows: filtered.slice(offset, offset + limit), totalCount: filtered.length, query: { offset, limit, search: q.search, sectionId: q.sectionId } };
}

export function useHujjatNazoratModel(obyektId: number | null | undefined, davr?: string | null) {
  return useQuery({
    queryKey: ['hujjatNazorat', obyektId, davr ?? null],
    queryFn: () => hujjatNazoratModelOl({ obyektId: obyektId!, davr }),
    enabled: !!obyektId,
    staleTime: 30_000,
    retry: (n, e: any) => e?.code !== 'AUTH_REQUIRED' && e?.code !== 'HTTP_403' && n < 2,
  });
}

// ── raw read models (list views / drill-down) ──
export const nakopitelniyOl = (obyektId: number, davr?: string | null) => get({ amal: 'nakopitelniy', obyekt_id: obyektId, davr });
export const closeoutOl = (obyektId: number) => get({ amal: 'closeout', obyekt_id: obyektId });
export const ozgarishRoyxatOl = (obyektId: number, limit = 200) => get({ amal: 'ozgarish-royxat', obyekt_id: obyektId, limit });
export const forma3RoyxatOl = (p: { obyektId?: number; loyihaId?: number }) => get({ amal: 'forma3-royxat', obyekt_id: p.obyektId, loyiha_id: p.loyihaId });

// ── canonical port bindings (used by the generic workbench) ──
export const constructionDocumentControlPort: ConstructionDocumentControlPort = {
  read: ({ objectId, periodId }) => hujjatNazoratModelOl({ obyektId: Number(objectId), davr: periodId ?? null }),
};
export const progressValuationReadPort: ProgressValuationReadPort = {
  page: async ({ objectId, periodId, offset, limit, search, sectionId }) =>
    progressValuationPage(await hujjatNazoratModelOl({ obyektId: Number(objectId), davr: periodId ?? null }),
      { offset, limit, search, sectionId }),
};
export const projectCloseoutPort: ProjectCloseoutPort = {
  read: async ({ objectId }) => {
    const m = await hujjatNazoratModelOl({ obyektId: Number(objectId) });
    return { requirements: m.requirements, documents: m.documents };
  },
};
export const changeControlCommandPort: ChangeControlCommandPort = {
  create: async ({ objectId, operationId, change }) => {
    const j = await post({
      amal: 'ozgarish-yarat', obyekt_id: Number(objectId), operation_id: operationId,
      tur: change.kind, kind: change.kind, sabab: change.reason,
      effective_oy: null, evidence_izoh: change.reason,
      qatorlar: [{ qator_id: change.lineId, amal: 'hajm', yangi_hajm: change.quantityDelta }],
    });
    return { changeId: String(j.ozgarish_id), version: 1 };
  },
  decide: async ({ changeId, operationId, expectedVersion, decision, reason }) => {
    const j = decision === 'approved'
      ? await post({ amal: 'ozgarish-tasdiqlash', ozgarish_id: Number(changeId), operation_id: operationId, kutilgan_versiya: expectedVersion })
      : await post({ amal: 'ozgarish-qaytar', ozgarish_id: Number(changeId), operation_id: operationId, sabab: reason });
    return { version: Number(j.versiya ?? j.revision_seq ?? expectedVersion + 1) };
  },
};

/** Forma 3 yaratish: obyekt rejimi (`obyektId`) yoki shartnoma rejimi (`obyektId` yo'q + `shartnomaId` — shartnomaning barcha obyektlari). */
export const forma3Yarat = (p: { obyektId?: number | null; shartnomaId?: number | null; loyihaId?: number | null; aktIds: number[]; davrBoshi: string; davrOxiri: string; raqam?: string; operationId?: string }) =>
  post({ amal: 'forma3-yarat', obyekt_id: p.obyektId ?? null, shartnoma_id: p.shartnomaId ?? null, loyiha_id: p.loyihaId ?? null, akt_ids: p.aktIds, davr_boshi: p.davrBoshi, davr_oxiri: p.davrOxiri, raqam: p.raqam, operation_id: p.operationId });

/** Shartnoma rejimi uchun ro'yxat: shartnomaning faol obyektlaridagi tasdiqlangan F2 aktlar (davr ichida) + `band` belgisi. */
export type Forma3ShartnomaAkt = { akt_id: number; raqam: string | null; oy: string; obyekt_id: number; obyekt_nom: string | null; hujjat_jami: number | null; forma3_id: number | null; band: boolean; holat?: string | null; lifecycle_status?: string | null };
export type Forma3ShartnomaAktlar = { ok: true; shartnoma_id: number; obyektlar: Array<{ obyekt_id: number; nom: string | null }>; aktlar: Forma3ShartnomaAkt[] };
export const forma3ShartnomaAktlarOl = (p: { shartnomaId: number; davrBoshi: string; davrOxiri: string }): Promise<Forma3ShartnomaAktlar> =>
  get({ amal: 'forma3-shartnoma-aktlar', shartnoma_id: p.shartnomaId, davr_boshi: p.davrBoshi, davr_oxiri: p.davrOxiri });
export type Forma3ShartnomaRoyxatQator = { id: number; raqam: string | null; davr_boshi: string; davr_oxiri: string; holat: string | null; esf_holat: 'tayyor' | 'yuborildi' | 'qabul' | 'rad' | null; esf_tashqi_id: string | null; aktlar: number[]; versiya?: number; f2_eskirgan?: boolean };
/** P4: shartnomaning mavjud Forma 3 lari (ESF bo'limi har biri uchun). */
export const forma3ShartnomaRoyxatOl = (shartnomaId: number): Promise<{ ok: true; forma3lar: Forma3ShartnomaRoyxatQator[] }> =>
  get({ amal: 'forma3-shartnoma-royxat', shartnoma_id: shartnomaId });
export const forma3ShartnomaSmetaOl = (shartnomaId: number): Promise<{ ok: true; obyektlar: Record<string, unknown> }> =>
  get({ amal: 'forma3-shartnoma-smeta', shartnoma_id: shartnomaId });
export const forma3QaytaHisobla = (p: { forma3Id: number; kompaniyaId: number; tasdiq?: { versiya: number; manbaXesh: string } }): Promise<{
  ok: true; aktlar: number; versiya: number; manba_xesh: string; oldingi_ustamasiz: number | null;
  yadro: { ustamasiz: number; ustamali: number | null; qqs: number | null; qqs_bilan: number | null };
}> => post({ amal: 'forma3-qayta-hisobla', forma3_id: p.forma3Id, kompaniya_id: p.kompaniyaId, dry_run: !p.tasdiq, tasdiq: !!p.tasdiq,
  kutilgan_versiya: p.tasdiq?.versiya, manba_xesh: p.tasdiq?.manbaXesh });
/** Dastlabki F-3 (faqat o'qish): rasmiy = tasdiqlangan F-2 (saqlanadigan), dastlabki = tasdiqlangan + qoralama F-2 (saqlanmaydi). Ikkalasi yagona yadrodan. */
export type Forma3Jami = { akt_ids: number[]; soni: number; toliq: boolean; ustamasiz: number | null; yadro: { ustamasiz: number; ustamali: number | null; qqs: number | null; qqs_bilan: number | null } | null };
export type Forma3Dastlabki = {
  ok: true; forma3_id: number; holat: string; saqlangan_ustamasiz: number | null; saqlanmaydi: true;
  rasmiy: Forma3Jami; dastlabki: Forma3Jami & { qoralama_akt_ids: number[]; qoralama_soni: number };
  aktlar: Array<{ akt_id: number; raqam: string | null; obyekt_id: number; oy: string; holat: string }>;
};
export const forma3DastlabkiOl = (forma3Id: number): Promise<Forma3Dastlabki> => get({ amal: 'forma3-dastlabki', forma3_id: forma3Id });
/** P4: shartnomaning ESF ID maydonlari (my3 / kapital.imv / kadastr). Bo'sh matn → NULL. */
export const shartnomaEsfIdYoz = (p: { shartnomaId: number; idTuri: 'my3' | 'kapital' | 'kadastr' | null; my3?: string; kapital?: string; kadastr?: string }) =>
  post({ amal: 'shartnoma-esf-id', shartnoma_id: p.shartnomaId, id_turi: p.idTuri, my3: p.my3 ?? null, kapital: p.kapital ?? null, kadastr: p.kadastr ?? null });
/** P4: Forma 3 ESF holati + tashqi ID (faqat shu ikki maydon). */
export const forma3EsfHolatYoz = (p: { forma3Id: number; holat: 'tayyor' | 'yuborildi' | 'qabul' | 'rad' | null; tashqiId?: string | null }) =>
  post({ amal: 'forma3-esf-holat', forma3_id: p.forma3Id, holat: p.holat, tashqi_id: p.tashqiId ?? null });
/** ESF IKPU/birlik kodi xotirasi (20270212010000): migratsiya qo'llanmagan bo'lsa xato beradi — chaqiruvchi jim e'tiborsiz qoldiradi. */
export const esfKodOl = async (p: { kompaniyaId: number; nomlar: string[] }): Promise<Array<{ nom: string; ikpu: string | null; birlik_kodi: string | null; yangilandi: string | null }>> => {
  const j = await post({ amal: 'esf-kod-ol', kompaniya_id: p.kompaniyaId, nomlar: p.nomlar });
  return Array.isArray(j.kodlar) ? j.kodlar : [];
};
export const esfKodSaqla = (p: { kompaniyaId: number; qatorlar: Array<{ nom: string; ikpu: string | null; birlik_kodi: string | null }>; operationId?: string }) =>
  post({ amal: 'esf-kod-saqla', kompaniya_id: p.kompaniyaId, qatorlar: p.qatorlar, operation_id: p.operationId });
export const forma3QoidaBelgila = (p: { forma3Id: number; qoidaManba: string; operationId?: string }) =>
  post({ amal: 'forma3-qoida', forma3_id: p.forma3Id, qoida_manba: p.qoidaManba, operation_id: p.operationId });

// ── Ostatka istisnolari (egasi 2026-09-25: "smetada qilinmagan ishlar yoki
// bekor qilingan ishlar bo'lishi mumkin — bunga ham yechim bo'lishi kerak").
// Yangi jadval yo'q: kanonik o'zgartirish nazorati (t2_smeta_ozgarish,
// tur='olib_tashlash') — qoralama → tasdiq, audit, revision. Tasdiqlanganda
// t2_qator.hajm yangi hajmga tushadi (to'liq: 0, qolgan qismi: fakt).
export type OstatkaIstisnoQator = { qatorId: number; yangiHajm: number };
export async function ostatkaIstisnoYarat(p: {
  obyektId: number; qatorlar: OstatkaIstisnoQator[]; sabab: string; asos?: string | null; raqam?: string | null; operationId: string;
}): Promise<{ ozgarishId: number }> {
  const toliq = p.qatorlar.every((q) => q.yangiHajm === 0);
  const j = await post({
    amal: 'ozgarish-yarat', obyekt_id: p.obyektId, operation_id: p.operationId,
    tur: 'olib_tashlash', kind: toliq ? 'removed_work' : 'quantity_decrease',
    sabab: p.sabab, raqam: p.raqam || null, evidence_izoh: p.asos || null,
    qatorlar: p.qatorlar.map((q) => (q.yangiHajm === 0
      ? { qator_id: q.qatorId, amal: 'olib_tashlash', yangi_hajm: 0 }
      : { qator_id: q.qatorId, amal: 'hajm', yangi_hajm: q.yangiHajm })),
  });
  return { ozgarishId: Number(j.ozgarish_id) };
}
export const ozgarishTasdiqla = (p: { ozgarishId: number; versiya: number; operationId: string }) =>
  post({ amal: 'ozgarish-tasdiqlash', ozgarish_id: p.ozgarishId, kutilgan_versiya: p.versiya, operation_id: p.operationId });
export const ozgarishQaytar = (p: { ozgarishId: number; sabab: string; operationId: string }) =>
  post({ amal: 'ozgarish-qaytar', ozgarish_id: p.ozgarishId, sabab: p.sabab, operation_id: p.operationId });

// ── PTO nazorat (A11/A13 avtomatik tekshiruvi; FAQAT O'QISH, t2_pto_nazorat_v1) ──
export type PtoNazoratBolimKalit = 'f2_reestr_farq' | 'f2_fakt_ortiqcha' | 'reestr_yetim' | 'narxsiz' | 'dublikat_gumon';
export type PtoNazoratBolim = { soni: number; kesilgan: boolean; royxat: Array<Record<string, any>> } & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type PtoNazorat = {
  ok: true; obyekt_id: number; obyekt_nom: string | null; limit: number; jami: number; generated_at: string;
  bolimlar: Record<PtoNazoratBolimKalit, PtoNazoratBolim>;
};
export const ptoNazoratOl = (kompaniyaId: number, obyektId: number, limit = 50) =>
  get({ amal: 'pto-nazorat', kompaniya_id: kompaniyaId, obyekt_id: obyektId, limit }) as Promise<PtoNazorat>;

export function usePtoNazorat(kompaniyaId: number | null | undefined, obyektId: number | null | undefined) {
  return useQuery({
    queryKey: ['ptoNazorat', kompaniyaId, obyektId],
    queryFn: () => ptoNazoratOl(kompaniyaId!, obyektId!),
    enabled: !!kompaniyaId && !!obyektId,
    staleTime: 60_000,
    retry: (n, e: any) => e?.code !== 'AUTH_REQUIRED' && e?.code !== 'HTTP_403' && e?.code !== 'HTTP_501' && n < 1, // eslint-disable-line @typescript-eslint/no-explicit-any
  });
}

// ── Raqamlar nazorati (FAQAT O'QISH: t2_kesh_raqam_nazorat_v1 / t2_raqam_hisob_izoh_v1) ──
// holat: mos | farq | solishtirib_bolmadi. Solishtirilmagan narsa HECH QACHON «mos» emas; «hisoblanmoqda» — hali hisoblanmagan obyekt.
export type RaqamHolat = 'mos' | 'farq' | 'eslatma' | 'solishtirib_bolmadi' | 'malumot'; // farq = XATO (akt rangi faqat undan); eslatma = pulga ta’siri noaniq / ataylab bo‘lishi mumkin
export type RaqamTekshiruv = { kod: string; holat: RaqamHolat; miqdor: number | null; asos: number | null; sabab: string | null; tafsilot?: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type RaqamAkt = {
  akt_id: number; raqam: string | null; oy: string | null; akt_holat: string; holat: RaqamHolat;
  mos: number; farq: number; eslatma?: number; malumot?: number; solishtirib_bolmadi: number; xavf: number | null; tekshiruvlar: RaqamTekshiruv[]; qollanmaydi: string[];
};
export type RaqamTopilma = {
  akt_id: number | null; akt_raqam?: string | null; oy?: string | null; kod: string; holat: RaqamHolat; miqdor: number | null; asos: number | null; sabab: string | null;
  obyekt_id?: number; obyekt_nom?: string | null; soni?: number; tekshirildi?: number; taqqoslanmadi?: number; royxat?: Array<Record<string, any>>; tafsilot?: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
};
export type RaqamQamrov = { jami: number | null; tekshirildi: number | null; normasiz: number | null; normasiz_qoshimcha: number | null; istisno: number | null; ish_yoq: number | null; foiz: number | null; normasiz_qoshimcha_soni?: number };
export type RaqamJami = {
  aktlar: number; aktlar_mos: number; aktlar_farq: number; aktlar_eslatma?: number; aktlar_solishtirib_bolmadi: number; aktlar_malumotli?: number;
  topilma_soni: number; eslatma_soni?: number; solishtirilmagan_soni: number; malumot_soni?: number; normasiz_resurs_soni?: number; bekor_reestrda_soni?: number; topilma_kesilgan?: boolean; qamrov?: RaqamQamrov | null;
};
export type RaqamNatija = { ok: true; obyekt_id: number; obyekt_nom: string | null; hisoblandi: string; jami: RaqamJami; aktlar: RaqamAkt[]; obyekt: Array<Record<string, any>>; topilmalar: RaqamTopilma[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type RaqamObyekt = { obyekt_id: number; obyekt_nom: string | null; holat: 'tayyor' | 'hisoblanmoqda'; hisoblandi?: string | null; jami?: RaqamJami; natija?: RaqamNatija | null };
export type RaqamKompaniya = { ok: true; kompaniya_id: number; obyektlar: RaqamObyekt[]; tayyor_soni: number; hisoblanmoqda_soni: number; yangi_hisoblandi: number; topilmalar: RaqamTopilma[] };
export type RaqamQadam = Record<string, any> & { qadam: number; nom: string; formula?: string }; // eslint-disable-line @typescript-eslint/no-explicit-any
export type RaqamHisob = { ok: true; akt_id: number; raqam?: string | null; qadamlar: RaqamQadam[]; jami: Record<string, number | null>; qogoz: Record<string, number | null>; foiz_manbasi?: string; eslatma?: string };

/** Kutilmagan shakldagi javob sahifani yiqitmasin: xato deb qaytadi (UI «yuklab bo‘lmadi» deydi), hech qachon «farq topilmadi» emas. */
const shaklXato = () => Object.assign(new Error('Raqamlar nazorati javobi kutilgan shaklda emas'), { code: 'SHAKL' });
const qator = (x: unknown): x is unknown[] => Array.isArray(x);

/** Obyekt natijasining ro‘yxatlari massiv bo‘lmasa natija «hali hisoblanmagan» deb olinadi (yashil emas). */
export function raqamKompaniyaTekshir(d: unknown): RaqamKompaniya {
  const k = d as RaqamKompaniya | null;
  if (!k || typeof k !== 'object' || !qator(k.obyektlar) || !qator(k.topilmalar)) throw shaklXato();
  return {
    ...k,
    obyektlar: k.obyektlar.filter((o) => o && typeof o === 'object').map((o) => {
      const n = o.natija;
      return n && (!qator(n.aktlar) || !qator(n.topilmalar) || !n.jami) ? { ...o, natija: null } : o;
    }),
  };
}

export function raqamHisobTekshir(d: unknown): RaqamHisob {
  const h = d as RaqamHisob | null;
  if (!h || typeof h !== 'object' || !qator(h.qadamlar)) throw shaklXato();
  return h;
}

export const raqamNazoratOl = async (kompaniyaId: number, obyektId?: number | null) =>
  raqamKompaniyaTekshir(await get({ amal: 'raqam-nazorat', kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}) }));
export const raqamHisobOl = async (kompaniyaId: number, aktId: number) =>
  raqamHisobTekshir(await get({ amal: 'raqam-hisob', kompaniya_id: kompaniyaId, akt_id: aktId }));

const raqamRetry = (n: number, e: any) => e?.code !== 'AUTH_REQUIRED' && e?.code !== 'HTTP_403' && e?.code !== 'HTTP_501' && e?.code !== 'SHAKL' && n < 1; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Obyekt berilsa — shu obyektning batafsil natijasi; berilmasa — butun kompaniya (keshdan). Prodda funksiya yo'q bo'lsa HTTP_501: UI yashiriladi. */
export function useRaqamNazorat(kompaniyaId: number | null | undefined, obyektId?: number | null) {
  return useQuery({
    queryKey: ['raqamNazorat', kompaniyaId, obyektId ?? null],
    queryFn: () => raqamNazoratOl(kompaniyaId!, obyektId),
    enabled: !!kompaniyaId,
    staleTime: 60_000,
    retry: raqamRetry,
  });
}

// ── Reestr qatorini qo'lda yopish («Bekor qilingan akt reestrda hali faol» topilmasi): o'qish + bitta yozuv buyrug'i ──
export type ReestrBekorQator = { reestr_id: number; versiya: number; raqam: string; qqssiz: number | string | null; qqs_bilan: number | string | null; obyekt_ish: string | null; obyekt_nom: string | null; mumkin: boolean; sabab_kod: string | null };
export type ReestrBekorKorish = { ok: true; akt_id: number; qatorlar: ReestrBekorQator[] };
/** Kutilmagan shakldagi javob: SHAKL xatosi, tugma ko'rinmaydi, sahifa yiqilmaydi. */
export function reestrBekorKorishTekshir(d: unknown): ReestrBekorKorish {
  const k = d as ReestrBekorKorish | null;
  if (!k || typeof k !== 'object' || !qator(k.qatorlar)) throw shaklXato();
  return k;
}
export const reestrBekorKorishOl = async (kompaniyaId: number, aktId: number) =>
  reestrBekorKorishTekshir(await get({ amal: 'reestr-bekor-korish', kompaniya_id: kompaniyaId, akt_id: aktId }));
/** Funksiya prodda yo'q bo'lsa HTTP_501 -> UI tugmani ko'rsatmaydi. */
export function useReestrBekorKorish(kompaniyaId: number | null | undefined, aktId: number | null | undefined) {
  return useQuery({
    queryKey: ['reestrBekorKorish', kompaniyaId, aktId],
    queryFn: () => reestrBekorKorishOl(kompaniyaId!, aktId!),
    enabled: !!kompaniyaId && !!aktId,
    staleTime: 30_000,
    retry: raqamRetry,
  });
}
/** Yozish: /api/sb-yoz f2_reestr_bekor_v1 (financial.write; operation_id idempotent). Natija { ok, code?, error? }. */
export async function reestrBekorQil(p: { kompaniyaId: number; reestrId: number; versiya: number; sabab: string; operationId?: string }) {
  const { yozAmali } = await import('./supabase');
  return yozAmali({ amal: 'f2_reestr_bekor_v1', kompaniya_id: p.kompaniyaId, reestr_id: p.reestrId, kutilgan_versiya: p.versiya, sabab: p.sabab,
    operation_id: p.operationId ?? crypto.randomUUID() });
}

export function useRaqamHisob(kompaniyaId: number | null | undefined, aktId: number | null | undefined, yoqilgan: boolean) {
  return useQuery({
    queryKey: ['raqamHisob', kompaniyaId, aktId],
    queryFn: () => raqamHisobOl(kompaniyaId!, aktId!),
    enabled: yoqilgan && !!kompaniyaId && !!aktId,
    staleTime: 60_000,
    retry: raqamRetry,
  });
}
// ── PTO nazorati: hujjat qarzi, shubhali juft fakt, akt <-> fakt (t2_kesh_pto_qarz_v1) va obyektning boshqa nomlari ──
export type PtoHujjatTur = 'aosr' | 'oraliq_qabul' | 'sinov' | 'ijro_sxema' | 'laboratoriya';
/** null — tizim bilmaydi (0 emas). */
export type PtoHujjat = { tur: PtoHujjatTur; kerak: number | null; bor: number | null; yoq: number | null; qisman?: number | null; sanasiz: number | null; imzosiz: number | null; skansiz: number | null; avto?: number | null };
type PtoObyektBelgi = { obyekt_id: number; obyekt_nom?: string | null };
export type PtoObyekt = { obyekt_id: number; obyekt_nom: string | null; holat: 'tayyor' | 'hisoblanmoqda'; hisoblandi?: string | null; hujjatlar?: PtoHujjat[];
  juft_soni?: number; fakt_akt_yoq_soni?: number; akt_fakt_yoq_soni?: number; boglanmagan_akt_soni?: number };
export type PtoJuft = Partial<PtoObyektBelgi> & { a_id: number; b_id: number; a_kod: string | null; b_kod: string | null; a_nom: string | null; b_nom: string | null; birlik: string | null; hajm: number; oxshash: number; izoh?: string };
export type PtoFaktAktYoq = Partial<PtoObyektBelgi> & { qator_id: number; kod: string | null; nom: string | null; birlik: string | null; fakt_hajm: number };
export type PtoAktFaktYoq = Partial<PtoObyektBelgi> & { akt_id: number; raqam: string | null; sana: string | null; ish_nomi: string | null; qator_id: number | null; qator_nom: string | null; birlik: string | null };
export type PtoRoyxatlar = { juftlar: PtoJuft[]; belgilangan: PtoJuft[]; fakt_akt_yoq: PtoFaktAktYoq[]; akt_fakt_yoq: PtoAktFaktYoq[] };
export type PtoQarz = PtoRoyxatlar & { ok: true; kompaniya_id: number; obyektlar: PtoObyekt[]; hisoblanmoqda_soni: number; natija: (PtoRoyxatlar & PtoObyekt) | null };
export type ObyektNomlari = { ok: true; obyektlar: { id: number; nom: string }[]; sinonimlar: { id: number; obyekt_id: number; nom: string }[] };

const ptoShaklXato = () => Object.assign(new Error('PTO nazorati javobi kutilgan shaklda emas'), { code: 'SHAKL' });
const royxatlarBor = (x: Partial<PtoRoyxatlar> | null | undefined) => !!x && [x.juftlar, x.belgilangan, x.fakt_akt_yoq, x.akt_fakt_yoq].every(Array.isArray);
export function ptoQarzTekshir(d: unknown): PtoQarz {
  const k = d as PtoQarz | null;
  if (!k || typeof k !== 'object' || !Array.isArray(k.obyektlar) || !royxatlarBor(k)) throw ptoShaklXato();
  if (k.natija && !royxatlarBor(k.natija)) throw ptoShaklXato();
  return { ...k, obyektlar: k.obyektlar.filter((o) => o && typeof o === 'object').map((o) => (o.holat === 'tayyor' && !Array.isArray(o.hujjatlar) ? { ...o, holat: 'hisoblanmoqda' as const } : o)) };
}
export function obyektNomlariTekshir(d: unknown): ObyektNomlari {
  const k = d as ObyektNomlari | null;
  if (!k || typeof k !== 'object' || !Array.isArray(k.obyektlar) || !Array.isArray(k.sinonimlar)) throw ptoShaklXato();
  return k;
}
export const ptoQarzOl = async (kompaniyaId: number, obyektId?: number | null) =>
  ptoQarzTekshir(await get({ amal: 'pto-qarz', kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}) }));
export const obyektNomlariOl = async (kompaniyaId: number) => obyektNomlariTekshir(await get({ amal: 'obyekt-sinonim', kompaniya_id: kompaniyaId }));
export const juftBelgila = (p: { kompaniyaId: number; obyektId: number; qatorA: number; qatorB: number; izoh?: string; belgi: boolean }) =>
  post({ amal: 'juft-belgi', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, qator_a: p.qatorA, qator_b: p.qatorB, izoh: p.izoh ?? null, belgi: p.belgi, operation_id: crypto.randomUUID() });
export const obyektSinonimYoz = (p: { kompaniyaId: number; obyektId: number; nom?: string; ochirId?: number }) =>
  post({ amal: 'obyekt-sinonim-yoz', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, nom: p.nom ?? null, ochir_id: p.ochirId ?? null, operation_id: crypto.randomUUID() });

export function usePtoQarz(kompaniyaId: number | null | undefined, obyektId: number | null, yoqilgan: boolean) {
  return useQuery({
    queryKey: ['ptoQarz', kompaniyaId, obyektId],
    queryFn: () => ptoQarzOl(kompaniyaId!, obyektId),
    enabled: yoqilgan && !!kompaniyaId,
    staleTime: 60_000,
    retry: raqamRetry,
  });
}
export function useObyektNomlari(kompaniyaId: number | null | undefined, yoqilgan = true) {
  return useQuery({
    queryKey: ['obyektNomlari', kompaniyaId],
    queryFn: () => obyektNomlariOl(kompaniyaId!),
    enabled: yoqilgan && !!kompaniyaId,
    staleTime: 5 * 60_000,
    retry: raqamRetry,
  });
}

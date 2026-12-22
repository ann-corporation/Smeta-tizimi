/**
 * Copy / cut / paste of estimate works (Smeta Studio). Rows travel as a structured payload (custom MIME type,
 * mirrored in localStorage so a second tab of the same browser can read it) AND as plain tab-separated text for Excel.
 * The payload is UNTRUSTED input: it is rebuilt field by field from a whitelist, never spread, and pasting goes through the
 * same validated commands as every other edit (ADD_OCCURRENCE, SET_COEFFICIENTS, SET_PRICE, SUBSTITUTE_RESOURCE, SET_RESOURCE_KAT).
 * Data of one company never pastes into another.
 */
import { normDec, type CatalogResource, type EstimateDoc, type Occurrence, type PriceChoice, type RecipeSnapshot, type ResourceOverride, type Substitution, type WorkCoefficient } from './model';
import type { StudioCommand } from './commands';

export const CLIP_MIME = 'application/x-qurai-studio-rows+json';
export const CLIP_KIND = 'qurai-studio-rows';
const CLIP_KEY = 'smeta-studio:row-clipboard';
export const MAX_CLIP_ROWS = 500;
const MAX_CLIP_CHARS = 8_000_000;

export type ClipPayload = { kind: typeof CLIP_KIND; version: 1; companyId: number | null; rows: Occurrence[] };
const bad = (): never => { throw new Error('CLIPBOARD_INVALID'); };
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 600): string => (typeof v === 'string' && v.length <= max ? v : bad());
const strN = (v: unknown, max = 600): string | null => (v == null ? null : str(v, max));
const dec = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? normDec(String(v), 'CLIPBOARD_INVALID') : bad());
const decN = (v: unknown): string | null => (v == null ? null : dec(v));
const arr = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : bad());
const int = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : bad());

function resource(v: unknown): CatalogResource {
  if (!isObj(v)) return bad();
  return { id: str(v.id, 800), code: strN(v.code, 200), name: strN(v.name, 600), unitCode: strN(v.unitCode, 400), type: strN(v.type, 80),
    ...(v.resourceIdCode != null ? { resourceIdCode: str(v.resourceIdCode, 100) } : {}) };
}
function recipe(v: unknown): RecipeSnapshot {
  if (!isObj(v)) return bad();
  if (v.status !== 'EXACT' && v.status !== 'AMBIGUOUS' && v.status !== 'MISSING') bad();
  return { recipeId: str(v.recipeId, 900), status: v.status as RecipeSnapshot['status'], resource: v.resource == null ? null : resource(v.resource), norm: decN(v.norm),
    candidates: arr(v.candidates, 200).map(resource), candidateCount: int(v.candidateCount),
    prices: arr(v.prices, 500).map(p => { if (!isObj(p)) return bad(); return { id: str(p.id, 800), region: strN(p.region, 100), price: strN(p.price, 60), transport: strN(p.transport, 60) }; }), priceCount: int(v.priceCount) };
}
function justification(v: unknown): PriceChoice['justification'] {
  // Kept as an opaque, size-bounded JSON value; the SET_PRICE command re-validates it (justificationOf) and rejects anything malformed.
  if (v == null) return null;
  if (!isObj(v) || JSON.stringify(v).length > 20_000) return bad();
  return JSON.parse(JSON.stringify(v)) as PriceChoice['justification'];
}
function override(v: unknown): ResourceOverride {
  if (!isObj(v)) return bad();
  const out: ResourceOverride = {};
  if (v.price != null) {
    const p = v.price; if (!isObj(p)) return bad();
    const price: PriceChoice = { value: dec(p.value), basis: str(p.basis, 40) as PriceChoice['basis'], evidence: str(p.evidence, 600), sourcePriceId: strN(p.sourcePriceId, 800) };
    if (p.justification != null) price.justification = justification(p.justification);
    out.price = price;
  }
  if (v.substitution != null) {
    const s = v.substitution; if (!isObj(s)) return bad();
    const sub: Substitution = { resource: resource(s.resource), reason: str(s.reason, 600), conversion: dec(s.conversion), conversionEvidence: strN(s.conversionEvidence, 600),
      normOverride: s.normOverride == null ? null : (() => { const n = s.normOverride; if (!isObj(n)) return bad(); return { value: dec(n.value), evidence: str(n.evidence, 600) }; })() as Substitution['normOverride'] };
    out.substitution = sub;
  }
  if (v.kat != null) out.kat = str(v.kat, 20);
  return out;
}
function coefficient(v: unknown): WorkCoefficient {
  if (!isObj(v)) return bad();
  return { id: str(v.id, 64), name: str(v.name, 300), value: dec(v.value), scope: str(v.scope, 20) as WorkCoefficient['scope'], evidence: str(v.evidence, 600),
    origin: str(v.origin, 20) as WorkCoefficient['origin'], accepted: v.accepted === true };
}
function occurrence(v: unknown): Occurrence {
  if (!isObj(v) || !isObj(v.source) || !isObj(v.basis) || !isObj(v.overrides)) return bad();
  const s = v.source, b = v.basis;
  const rec = arr(v.recipe, 1000).map(recipe);
  const ids = new Set(rec.map(r => r.recipeId));
  if (ids.size !== rec.length) bad();
  const overrides: Record<string, ResourceOverride> = {};
  for (const [k, o] of Object.entries(v.overrides)) { if (!ids.has(k)) bad(); overrides[k] = override(o); }
  const out: Occurrence = {
    id: 'x', sectionId: 'x',
    source: { catalogRevision: str(s.catalogRevision, 100), workId: str(s.workId, 800), code: str(s.code, 100), name: strN(s.name, 600), unitCode: strN(s.unitCode, 60), tableLabel: strN(s.tableLabel, 600) },
    quantity: decN(v.quantity),
    basis: { scale: decN(b.scale), unitLabel: strN(b.unitLabel, 60), evidence: strN(b.evidence, 600), origin: b.origin == null ? null : (str(b.origin, 20) as 'OBSERVED' | 'OPERATOR') },
    recipe: rec, overrides,
  };
  if (v.coefficients != null) out.coefficients = arr(v.coefficients, 20).map(coefficient);
  if (v.material != null) out.material = str(v.material, 300);
  if (v.ishora != null) { if (v.ishora !== -1) bad(); out.ishora = -1; }
  return out;
}

/** Validates an untrusted payload strictly; throws CLIPBOARD_INVALID / CLIPBOARD_OTHER_COMPANY. */
export function parseClipPayload(raw: unknown, company: number | null): ClipPayload {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_CLIP_CHARS) bad();
    try { value = JSON.parse(raw); } catch { return bad(); }
  }
  if (!isObj(value) || value.kind !== CLIP_KIND || value.version !== 1) return bad();
  const from = value.companyId == null ? null : Number.isSafeInteger(value.companyId) ? value.companyId as number : bad();
  if (from !== company) throw new Error('CLIPBOARD_OTHER_COMPANY');
  const rows = arr(value.rows, MAX_CLIP_ROWS).map(occurrence);
  if (!rows.length) bad();
  return { kind: CLIP_KIND, version: 1, companyId: from, rows };
}

const cell = (v: string | null | undefined) => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
/** Plain text for Excel: code, name, unit, quantity (canonical decimal point). */
export function rowsToTsv(rows: Occurrence[]): string {
  return rows.map(w => [w.source.code, w.source.name, w.basis.unitLabel, w.quantity].map(cell).join('\t')).join('\n');
}

export function buildClip(doc: EstimateDoc, ids: string[], company: number | null): { payload: ClipPayload; text: string } | null {
  const rows = ids.map(id => doc.occurrences[id]).filter((w): w is Occurrence => !!w).slice(0, MAX_CLIP_ROWS);
  if (!rows.length) return null;
  return { payload: { kind: CLIP_KIND, version: 1, companyId: company, rows: structuredClone(rows) }, text: rowsToTsv(rows) };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | null => (typeof localStorage === 'undefined' ? null : localStorage);
/** Mirror for other tabs: used only when the pasted plain text is exactly the text we put on the clipboard. */
export function mirrorClip(clip: { payload: ClipPayload; text: string }, store: Store | null = defaultStore()) {
  try { store?.setItem(CLIP_KEY, JSON.stringify({ text: clip.text, payload: clip.payload })); } catch { /* quota/private mode: the MIME type still works */ }
}
export function readMirror(text: string, store: Store | null = defaultStore()): string | null {
  try {
    const raw = store?.getItem(CLIP_KEY); if (!raw) return null;
    const m = JSON.parse(raw);
    return isObj(m) && m.text === text && isObj(m.payload) ? JSON.stringify(m.payload) : null;
  } catch { return null; }
}

/** One BATCH (= one undo step): add every row after `index` of `sectionId` with fresh ids, keeping resources, coefficients, prices, quantity. */
export function pasteCommands(rows: Occurrence[], sectionId: string, index: number, newId: () => string): { commands: StudioCommand[]; ids: string[] } {
  const commands: StudioCommand[] = [], ids: string[] = [];
  rows.forEach((w, i) => {
    const id = newId(); ids.push(id);
    commands.push({ type: 'ADD_OCCURRENCE', occurrenceId: id, sectionId, source: w.source, recipe: w.recipe, quantity: w.quantity, basis: w.basis, ...(w.material ? { material: w.material } : {}), ...(w.ishora ? { minus: true } : {}) });
    commands.push({ type: 'MOVE_OCCURRENCE', occurrenceId: id, sectionId, index: index + i });
    if (w.coefficients?.length) commands.push({ type: 'SET_COEFFICIENTS', occurrenceId: id, coefficients: w.coefficients });
    for (const [recipeId, o] of Object.entries(w.overrides)) {
      // Substitution first: it clears the price chosen for the original resource.
      if (o.substitution) commands.push({ type: 'SUBSTITUTE_RESOURCE', occurrenceId: id, recipeId, substitution: o.substitution });
      if (o.price) commands.push({ type: 'SET_PRICE', occurrenceId: id, recipeId, price: o.price });
      if (o.kat) commands.push({ type: 'SET_RESOURCE_KAT', occurrenceId: id, recipeId, kat: o.kat });
    }
  });
  return { commands, ids };
}

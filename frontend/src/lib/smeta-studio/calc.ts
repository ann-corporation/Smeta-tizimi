/**
 * Deterministic draft calculation. Resource quantity = work quantity × norm × conversion
 * ÷ basis scale, rounded half-away to 6 places; line amount = quantity × price rounded to
 * 2 places (line-level rounding, then exact sums). Any unknown input keeps the result NULL:
 * totals are reported as `amount` (NULL if anything is unknown) plus `knownAmount` and an
 * `unresolved` count, so the operator always sees what is missing instead of a fake total.
 */
import { previewResourceAmount, previewResourceQuantity } from '../catalog-extraction/norm-catalog';
import type { CatalogResource, CoefScope, EstimateDoc, Occurrence, PriceBasis } from './model';
import { resourceFacts } from '../resource-semantics';
import { mashinistMehnati } from '../narx-bildirishnoma';

export type LineIssue = 'RESOURCE_UNRESOLVED' | 'NORM_UNKNOWN' | 'PRICE_MISSING' | 'QUANTITY_MISSING' | 'BASIS_UNCONFIRMED';
export type LineCalc = {
  recipeId: string; resource: CatalogResource | null; original: CatalogResource | null; substituted: boolean;
  norm: string | null; normOverridden: boolean; quantity: string | null;
  price: string | null; priceBasis: PriceBasis | null; amount: string | null; issues: LineIssue[];
  /** Product of the accepted work coefficients that apply to this resource (null = none). */
  coefficient?: string | null;
};
export type Totals = { amount: string | null; knownAmount: string; unresolved: number };
export type OccurrenceCalc = Totals & { id: string; lines: LineCalc[]; issues: LineIssue[] };
export type SectionCalc = Totals & { id: string };
export type DocCalc = { occurrences: Record<string, OccurrenceCalc>; sections: Record<string, SectionCalc>; total: Totals };

const cents = (v: string) => { if (!/^-?\d+\.\d{2}$/.test(v)) throw new Error('MONEY_INVALID'); return BigInt(v.replace('.', '')); };
const money = (c: bigint) => { const neg = c < 0n, t = (neg ? -c : c).toString().padStart(3, '0'); return (neg ? '-' : '') + t.slice(0, -2) + '.' + t.slice(-2); };
/** «исключать» positions: the same computation, negative sign. */
const manfiy = (v: string | null) => (v == null || /^0(\.0+)?$/.test(v) ? v : v.startsWith('-') ? v.slice(1) : '-' + v);

/** Exact decimal product of two canonical non-negative decimals. */
export function mulDec(a: string, b: string): string {
  const [ai, af = ''] = a.split('.'), [bi, bf = ''] = b.split('.');
  const places = af.length + bf.length, p = (BigInt(ai + af) * BigInt(bi + bf)).toString().padStart(places + 1, '0');
  return places ? p.slice(0, -places) + '.' + p.slice(-places) : p;
}

function sum(parts: Totals[] | Array<string | null>): Totals {
  let known = 0n, unresolved = 0;
  for (const p of parts) {
    if (p == null) unresolved++;
    else if (typeof p === 'string') known += cents(p);
    else { known += cents(p.knownAmount); unresolved += p.unresolved; }
  }
  return { amount: unresolved ? null : money(known), knownAmount: money(known), unresolved };
}

const SCOPE_CATS: Record<CoefScope, ReadonlySet<string> | null> = {
  ALL: null, ЧЕЛ: new Set(['ЧЕЛ']), МАШ: new Set(['МАШ']), 'ЧЕЛ+МАШ': new Set(['ЧЕЛ', 'МАШ']), МАТ: new Set(['МАТ', 'КАБ', 'М/К', 'БЕЗ СКЛАД']),
};
/** Exact product of the ACCEPTED coefficients whose scope covers this resource's cost category. */
export function coefficientFor(o: Occurrence, resource: CatalogResource | null): string | null {
  const list = (o.coefficients ?? []).filter(c => c.accepted);
  if (!list.length || !resource) return null;
  const cat = resourceFacts(resource).costCategory;
  let k: string | null = null;
  for (const c of list) {
    const cats = SCOPE_CATS[c.scope];
    if (cats && (!cat || !cats.has(cat))) continue;
    k = k == null ? c.value : mulDec(k, c.value);
  }
  return k;
}

const operatorPaid = (resource: CatalogResource | null) => mashinistMehnati({ nom: resource?.name });

export function calcOccurrence(o: Occurrence): OccurrenceCalc {
  const issues: LineIssue[] = [];
  if (o.quantity == null) issues.push('QUANTITY_MISSING');
  if (o.basis.scale == null) issues.push('BASIS_UNCONFIRMED');
  const lines = o.recipe.map((r): LineCalc => {
    const ov = o.overrides[r.recipeId] ?? {}, sub = ov.substitution ?? null;
    const lineIssues: LineIssue[] = [...issues];
    const resource = sub ? sub.resource : r.status === 'EXACT' ? r.resource : null;
    if (!resource) lineIssues.push('RESOURCE_UNRESOLVED');
    const norm = sub?.normOverride?.value ?? r.norm;
    if (norm == null) lineIssues.push('NORM_UNKNOWN');
    let quantity: string | null = null;
    const coefficient = coefficientFor(o, resource);
    if (resource && norm != null && o.quantity != null && o.basis.scale != null) {
      const base = sub ? mulDec(norm, sub.conversion) : norm;
      quantity = previewResourceQuantity(o.quantity, coefficient ? mulDec(base, coefficient) : base, o.basis.scale, o.basis.evidence ?? '');
    }
    const price = ov.price?.value ?? null;
    // Owner rule (2026-10-08, estimates too since 2026-12-31): machinists' labour is paid inside the machine-hour price, so its own missing price is not a gap.
    if (price == null && !operatorPaid(resource)) lineIssues.push('PRICE_MISSING');
    const amount = previewResourceAmount(quantity, price);
    const minus = o.ishora === -1;
    return { recipeId: r.recipeId, resource, original: r.resource, substituted: !!sub, norm, normOverridden: !!sub?.normOverride,
      quantity: minus ? manfiy(quantity) : quantity, price, priceBasis: ov.price?.basis ?? null, amount: minus ? manfiy(amount) : amount, issues: lineIssues, coefficient };
  });
  // A work without any recipe line has no computable cost: unknown, not zero.
  // Operator hours without a price add nothing and hide nothing; an unknown quantity, or a work made only of them, stays unknown.
  const counted = lines.filter(l => !(l.amount == null && l.price == null && l.quantity != null && operatorPaid(l.resource)));
  const t = counted.length ? sum(counted.map(l => l.amount)) : { amount: null, knownAmount: '0.00', unresolved: 1 };
  return { id: o.id, lines, issues, ...t };
}

export function calcDoc(doc: EstimateDoc): DocCalc {
  const occurrences: Record<string, OccurrenceCalc> = {};
  for (const o of Object.values(doc.occurrences)) occurrences[o.id] = calcOccurrence(o);
  const sections: Record<string, SectionCalc> = {};
  const walk = (id: string): Totals => {
    const s = doc.sections[id];
    const t = sum([...s.items.map(i => occurrences[i]), ...s.children.map(walk)]);
    sections[id] = { id, ...t };
    return t;
  };
  const total = sum(doc.rootOrder.map(walk));
  return { occurrences, sections, total };
}

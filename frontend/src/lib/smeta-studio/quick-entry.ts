/**
 * Quick-entry lookup for the work sheet: a norm code or a few words -> a short list of catalogue works.
 * Pure and synchronous (the catalogue index is in memory); the caller debounces and drops stale answers.
 * Codes are compared through `qidiruvKaliti`, so Cyrillic/Latin lookalike letters are equal.
 */
import { qidiruvKaliti } from '../../i18n/lotin-kirill';
import type { NormWork } from '../catalog-extraction/norm-catalog';

export type QuickCatalog = {
  allWorks(): NormWork[];
  search(query: string, page: number, scope?: number): { rows: NormWork[]; total: number };
};
export type QuickResult = {
  /** The single work whose code equals the query (Enter adds it at once); null when none or ambiguous. */
  exact: NormWork | null;
  rows: NormWork[];
};

/** Cyrillic letters that look like a Latin letter (Е/E, С/C, Н/H…): norm codes are typed in either layout. */
const LOOKALIKE: Record<string, string> = { а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i' };
/** Code key: case, dash variants, spaces and lookalike letters are ignored. */
export function kodKaliti(code: string): string {
  return String(code ?? '').toLowerCase().replace(/[а-яёі]/g, c => LOOKALIKE[c] ?? c).replace(/[‐‑–—−]/g, '-').replace(/\s+/g, '');
}

const indexes = new WeakMap<object, Map<string, NormWork[]>>();
function codeIndex(catalog: QuickCatalog): Map<string, NormWork[]> {
  let index = indexes.get(catalog);
  if (!index) {
    index = new Map();
    for (const w of catalog.allWorks()) {
      const key = kodKaliti(w.code ?? '');
      if (!key) continue;
      const list = index.get(key);
      if (list) list.push(w); else index.set(key, [w]);
    }
    indexes.set(catalog, index);
  }
  return index;
}

export const QUICK_LIMIT = 8;
/** How often this company picked a work (work id -> count); used works are offered first. Absent = no history. */
export type QuickUsage = Record<string, number>;

export function quickSuggest(catalog: QuickCatalog, query: string, limit = QUICK_LIMIT, usage: QuickUsage = {}): QuickResult {
  const words = qidiruvKaliti(query);
  const used = (w: NormWork) => usage[w.id] ?? 0;
  if (!words.trim()) {
    // Nothing typed yet: the company's most used works, so a repeat estimate needs no typing at all.
    const ids = Object.entries(usage).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
    if (!ids.length) return { exact: null, rows: [] };
    const byId = new Map(catalog.allWorks().map(w => [w.id, w]));
    return { exact: null, rows: ids.map(id => byId.get(id)).filter((w): w is NormWork => !!w) };
  }
  const key = kodKaliti(query);
  const index = codeIndex(catalog);
  const same = index.get(key) ?? [];
  const pool: NormWork[] = [];
  const seen = new Set<string>();
  const push = (w: NormWork) => { if (!seen.has(w.id)) { seen.add(w.id); pool.push(w); } };
  same.forEach(push);
  const exactCount = pool.length;
  // Codes that start with what was typed come before free-text matches; within each group used works go first.
  const prefix: NormWork[] = [];
  for (const [code, list] of index) {
    if (code !== key && code.startsWith(key)) { prefix.push(...list); if (prefix.length >= limit * 4) break; }
  }
  const text = catalog.search(query, 0).rows;
  const byUse = (a: NormWork[]) => a.map((w, i) => ({ w, i })).sort((x, y) => used(y.w) - used(x.w) || x.i - y.i).map(x => x.w);
  byUse(prefix).forEach(push); byUse(text).forEach(push);
  const rows = [...pool.slice(0, exactCount), ...pool.slice(exactCount)].slice(0, limit);
  return { exact: same.length === 1 ? same[0] : null, rows };
}

const usageKey = (company: number | null) => `smeta-studio:quick-usage:${company ?? 0}`;
export function loadQuickUsage(company: number | null, storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): QuickUsage {
  try {
    const raw = JSON.parse(storage?.getItem(usageKey(company)) ?? '{}');
    const out: QuickUsage = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) for (const [id, n] of Object.entries(raw)) if (typeof n === 'number' && Number.isFinite(n) && n > 0 && id.length < 200) out[id] = n;
    return out;
  } catch { return {}; }
}
export function rememberQuickUse(company: number | null, workId: string, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): QuickUsage {
  const usage = loadQuickUsage(company, storage);
  usage[workId] = (usage[workId] ?? 0) + 1;
  // Keep the 200 most used only.
  const top = Object.fromEntries(Object.entries(usage).sort((a, b) => b[1] - a[1]).slice(0, 200));
  try { storage?.setItem(usageKey(company), JSON.stringify(top)); } catch { /* private mode: no memory, still works */ }
  return top;
}
/** Adds the picked work to the estimate; resolves to the new row id (or null when it was not added). */
export type QuickAdd = (work: NormWork) => Promise<string | null>;
/** Same, as a yes/no for the quick-entry field. */
export type QuickPick = (work: NormWork) => Promise<boolean>;

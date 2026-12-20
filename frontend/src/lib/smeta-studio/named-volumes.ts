/**
 * Named volumes (ABC style): "Ф1 = 12*0,6", "Ф2 = Ф1*2+3"; a work's volume cell may say "Ф1+Ф2*0,5".
 * The arithmetic is NOT reimplemented: every name is replaced by its resolved number in parentheses and the text goes through the
 * same exact-decimal evaluator that manual entry uses (smeta-ai/ifoda), so a formula gives exactly what typing the numbers would.
 * Names are case-insensitive. They may not start with x/х (those letters are the multiplication sign: "3x4").
 */
import { ifodaHisobla } from '../smeta-ai/ifoda';
import { normDec, type NamedVolume } from './model';

export const MAX_VOLUMES = 100;
const NAME = /^[\p{L}_][\p{L}\p{N}_]{0,29}$/u;
const IDENT = /[\p{L}_][\p{L}\p{N}_]*/gu;
const TIMES = /^[xXхХ]/;
const KEY = (name: string) => name.trim().toLowerCase();

export type VolumeErrorCode = 'VOLUME_NAME_INVALID' | 'VOLUME_NAME_DUPLICATE' | 'VOLUME_FORMULA_INVALID' | 'VOLUME_UNDEFINED' | 'VOLUME_CYCLE' | 'VOLUME_TOO_MANY';
export class VolumeError extends Error {
  readonly code: VolumeErrorCode;
  readonly volume: string | null;
  constructor(code: VolumeErrorCode, volume: string | null = null) { super(code); this.code = code; this.volume = volume; }
}
const fail = (code: VolumeErrorCode, volume: string | null = null): never => { throw new VolumeError(code, volume); };

export function validVolumeName(name: string): boolean { return NAME.test(name.trim()) && !TIMES.test(name.trim()); }

/** Names (lower-cased) a formula refers to; a letter run starting with x/х is the times sign, not a name. */
export function referencedNames(formula: string): string[] {
  const out: string[] = [];
  for (const m of formula.matchAll(IDENT)) if (!TIMES.test(m[0])) out.push(KEY(m[0]));
  return out;
}
export const refersToVolume = (formula: string, volumes: readonly NamedVolume[] | undefined) =>
  !!volumes?.length && referencedNames(formula).some(n => volumes.some(v => KEY(v.name) === n));

/** Evaluates a formula against already resolved names (key -> canonical number). Throws VolumeError / the evaluator's error. */
export function evalWithNames(formula: string, values: ReadonlyMap<string, string>): string {
  const text = formula.replace(IDENT, id => {
    if (TIMES.test(id)) return id;
    const v = values.get(KEY(id));
    if (v === undefined) return fail('VOLUME_UNDEFINED', id);
    return `(${v})`;
  });
  try { return normDec(ifodaHisobla(text, 5000).qiymat, 'QUANTITY_INVALID'); }
  catch (e) { if (e instanceof VolumeError) throw e; return fail('VOLUME_FORMULA_INVALID'); }
}

/** Validates the list and resolves every name; throws on the first problem (undefined name, cycle, bad formula, duplicate…). */
export function resolveVolumes(volumes: readonly NamedVolume[]): Map<string, string> {
  if (volumes.length > MAX_VOLUMES) fail('VOLUME_TOO_MANY');
  const byKey = new Map<string, NamedVolume>();
  for (const v of volumes) {
    if (typeof v?.name !== 'string' || !validVolumeName(v.name)) fail('VOLUME_NAME_INVALID', String(v?.name ?? ''));
    if (typeof v.formula !== 'string' || !v.formula.trim() || v.formula.length > 500) fail('VOLUME_FORMULA_INVALID', v.name);
    if (byKey.has(KEY(v.name))) fail('VOLUME_NAME_DUPLICATE', v.name);
    byKey.set(KEY(v.name), v);
  }
  const values = new Map<string, string>(), state = new Map<string, 1 | 2>();
  const visit = (key: string) => {
    if (state.get(key) === 2) return;
    if (state.get(key) === 1) fail('VOLUME_CYCLE', byKey.get(key)!.name);
    state.set(key, 1);
    const v = byKey.get(key)!;
    for (const ref of referencedNames(v.formula)) {
      if (!byKey.has(ref)) fail('VOLUME_UNDEFINED', ref);
      visit(ref);
    }
    try { values.set(key, evalWithNames(v.formula, values)); }
    catch (e) { if (e instanceof VolumeError && e.volume == null) fail(e.code, v.name); throw e; }
    state.set(key, 2);
  };
  for (const key of byKey.keys()) visit(key);
  return values;
}

/** Non-throwing variant for the UI: the resolved values, or the first error. */
export function checkVolumes(volumes: readonly NamedVolume[]): { ok: true; values: Map<string, string> } | { ok: false; code: VolumeErrorCode; volume: string | null } {
  try { return { ok: true, values: resolveVolumes(volumes) }; }
  catch (e) { return e instanceof VolumeError ? { ok: false, code: e.code, volume: e.volume } : { ok: false, code: 'VOLUME_FORMULA_INVALID', volume: null }; }
}

/** Formula text with every reference to rom (case-insensitive) written as 	o; everything else is untouched. */
export function renameInFormula(formula: string, from: string, to: string): string {
  const key = KEY(from);
  return formula.replace(IDENT, id => (!TIMES.test(id) && KEY(id) === key ? to : id));
}

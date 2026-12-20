/**
 * Price memory: when a work is added (quick entry, catalogue, paste), every resource line that has no price takes the price the user
 * ALREADY chose in THIS estimate for the same resource (same code and unit) — through the ordinary SET_PRICE command, inside the
 * same undo step as the add. Nothing is guessed: a set price is never overwritten, a substituted or explicitly cleared line is left
 * alone, and if the estimate holds two different prices for that resource the line stays unpriced (the user chooses in the pricing step).
 * No network: only the document in memory is read.
 */
import { calcOccurrence } from './calc';
import { applyCommand, type StudioCommand } from './commands';
import type { EstimateDoc, PriceChoice } from './model';

export const MEMORY_EVIDENCE_PREFIX = 'Shu smetadan: ';
const keyOf = (code: string | null | undefined, unit: string | null | undefined) => (code ? `${code}\u0001${unit ?? ''}` : null);

export type PriceMemory = { commands: StudioCommand[]; conflicts: number };

/** SET_PRICE commands for the unpriced lines of one occurrence of `doc` (call it on the document AFTER the add). */
export function priceMemoryCommands(doc: EstimateDoc, occurrenceId: string): PriceMemory {
  const occ = doc.occurrences[occurrenceId];
  if (!occ) return { commands: [], conflicts: 0 };
  const known = new Map<string, Map<string, PriceChoice>>();
  for (const o of Object.values(doc.occurrences)) {
    if (o.id === occurrenceId) continue;
    for (const r of o.recipe) {
      const ov = o.overrides[r.recipeId];
      const k = r.resource ? keyOf(r.resource.code, r.resource.unitCode) : null;
      if (!k || !ov?.price || ov.substitution || ov.price.value == null) continue;
      const byValue = known.get(k) ?? new Map<string, PriceChoice>();
      if (!byValue.has(ov.price.value)) byValue.set(ov.price.value, ov.price);
      known.set(k, byValue);
    }
  }
  const commands: StudioCommand[] = [];
  let conflicts = 0;
  for (const line of calcOccurrence(occ).lines) {
    if (line.price != null || line.substituted || !line.resource) continue;
    if (occ.overrides[line.recipeId]?.price !== undefined) continue; // set, or deliberately cleared: not ours to touch
    const k = keyOf(line.resource.code, line.resource.unitCode);
    const choices = k ? known.get(k) : undefined;
    if (!choices?.size) continue;
    if (choices.size > 1) { conflicts += 1; continue; }
    const p = [...choices.values()][0];
    const evidence = p.evidence.startsWith(MEMORY_EVIDENCE_PREFIX) ? p.evidence : MEMORY_EVIDENCE_PREFIX + p.evidence;
    commands.push({ type: 'SET_PRICE', occurrenceId, recipeId: line.recipeId, price: { ...p, evidence } });
  }
  return { commands, conflicts };
}

/** `cmd` (adding the works `ids`) extended with the remembered prices, still ONE command = one undo step. */
export function withPriceMemory(doc: EstimateDoc, cmd: StudioCommand, ids: string[], label: string): { command: StudioCommand; applied: number; conflicts: number } {
  let next: EstimateDoc;
  try { next = applyCommand(doc, cmd); } catch { return { command: cmd, applied: 0, conflicts: 0 }; }
  const extra: StudioCommand[] = [];
  let conflicts = 0;
  for (const id of ids) { const m = priceMemoryCommands(next, id); extra.push(...m.commands); conflicts += m.conflicts; }
  if (!extra.length) return { command: cmd, applied: 0, conflicts };
  const base = cmd.type === 'BATCH' ? cmd.commands : [cmd];
  return { command: { type: 'BATCH', label: cmd.type === 'BATCH' ? cmd.label : label, commands: [...base, ...extra] }, applied: extra.length, conflicts };
}

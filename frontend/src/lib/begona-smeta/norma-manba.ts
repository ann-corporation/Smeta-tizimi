/**
 * Begona smeta — mavjud normativ katalogni (`StudioNormCatalog`: kutubxona yoki legacy) `NormaManba` ga o'raydi.
 * Yangi katalog o'quvchisi YO'Q: ro'yxat `allWorks()`, sarf — `load()` + `detail()` (shard/qobiq bir marta yuklanadi),
 * birlik bazasi — studiyadagi `catalogueBasis` (kuzatilgan/manbadan aniq o'lchov; noma'lum bo'lsa null).
 */
import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { StudioNormCatalog } from '../catalog-extraction/norm-library';
import { catalogueBasis } from '../smeta-studio/catalog-bridge';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import type { NormaManba, SarfQator } from './norma';

export function normaManbasiniYasa(cat: StudioNormCatalog): NormaManba {
  const indeks = new Map<string, NormWork[]>();
  for (const w of cat.allWorks()) {
    const k = kodKalit(w.code);
    if (!k) continue;
    const l = indeks.get(k);
    if (l) l.push(w); else indeks.set(k, [w]);
  }
  return {
    topish(kod) {
      return (indeks.get(kod) ?? []).map((w) => {
        const b = catalogueBasis(cat, w.unitCode);
        const scale = b.scale == null ? null : Number(b.scale);
        return { id: w.id, kod: w.code, scale: scale != null && Number.isFinite(scale) && scale > 0 ? scale : null, baza: b.unitLabel };
      });
    },
    async sarf(id) {
      await cat.load(id);
      const birinchi = cat.detail(id);
      if (birinchi.workCodeAmbiguous) throw new Error('KOD_IKKI_MANOLI');
      const out: SarfQator[] = [];
      for (let sahifa = 0; sahifa * 25 < birinchi.recipeCount; sahifa++) {
        const d = sahifa === 0 ? birinchi : cat.detail(id, sahifa);
        for (const r of d.recipes) {
          const kodlar = [r.resourceCode, r.resourceIdCode, ...r.candidates.map((c) => c.code)]
            .map((c) => kodKalit(c)).filter((c): c is string => !!c);
          const norma = r.norm == null ? null : Number(r.norm);
          out.push({ kodlar, nom: r.candidates[0]?.name ?? null, norma: norma != null && Number.isFinite(norma) ? norma : null });
        }
      }
      return out;
    },
  };
}

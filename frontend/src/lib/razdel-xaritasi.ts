/**
 * Smeta qatori → eng yaqin razdel xaritasi (sof, bog'liqliksiz). `ijro-tayyorla` bu yerdan qayta eksport qiladi;
 * yengil modul — Excel/hujjat kutubxonalarini tortmaydi (testlar va yengil komponentlar uchun).
 */
export type QatorMeta = { id: number; ota_id: number | null; tartib: number | null; tur: string | null; nom: string | null };
export type RazdelInfo = { id: number | null; nom: string; yol: number[] };

export const RAZDELSIZ: RazdelInfo = { id: null, nom: '', yol: [Number.MAX_SAFE_INTEGER] };

/**
 * Razdel va uning ichidagi BARCHA pastki razdellar id lari. Yuqori razdel tanlanganda pastkilarining ishlari va hujjatlari ham
 * kiradi (aks holda yuqori razdel «0», ichidagisi «1» ko'rsatardi). Sikl bo'lsa ham tugaydi.
 */
export function razdelAvlodlari(meta: readonly QatorMeta[], razdelId: number): Set<number> {
  const bolalar = new Map<number, QatorMeta[]>();
  for (const m of meta) if (m.ota_id != null) { const l = bolalar.get(m.ota_id) ?? []; l.push(m); bolalar.set(m.ota_id, l); }
  const out = new Set<number>([razdelId]);
  const korilgan = new Set<number>();
  const navbat = [razdelId];
  while (navbat.length) {
    const id = navbat.pop() as number;
    if (korilgan.has(id)) continue;
    korilgan.add(id);
    for (const b of bolalar.get(id) ?? []) { if (b.tur === 'rz') out.add(b.id); navbat.push(b.id); }
  }
  return out;
}

/** Har qator uchun eng yaqin razdel (tur='rz') va uning tartib yo'li. */
export function razdelXaritasi(meta: readonly QatorMeta[]): Map<number, RazdelInfo> {
  const byId = new Map(meta.map((m) => [m.id, m] as const));
  const yolOf = new Map<number, number[]>();
  const yol = (id: number, kor = new Set<number>()): number[] => {
    const eski = yolOf.get(id); if (eski) return eski;
    const m = byId.get(id);
    if (!m || kor.has(id)) return [];
    kor.add(id);
    const ota = m.ota_id != null ? yol(m.ota_id, kor) : [];
    const r = [...ota, m.tartib ?? m.id];
    yolOf.set(id, r);
    return r;
  };
  const out = new Map<number, RazdelInfo>();
  for (const m of meta) {
    let cur: QatorMeta | undefined = m; let qadam = 0;
    while (cur && cur.tur !== 'rz' && qadam++ < 64) cur = cur.ota_id != null ? byId.get(cur.ota_id) : undefined;
    out.set(m.id, cur && cur.tur === 'rz' ? { id: cur.id, nom: cur.nom ?? '', yol: yol(cur.id) } : RAZDELSIZ);
  }
  return out;
}

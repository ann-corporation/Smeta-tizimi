/**
 * Yetkazuvchining O'Z oxirgi narxlari (sof funksiya). Manba — faqat o'z kompaniyasining avvalgi takliflari;
 * boshqa yetkazuvchi narxi hech qachon olinmaydi (server ham egasi bo'lmaganga faqat o'ziniki qaytaradi).
 */
import type { TenderTafsilot } from '../../api/t2-tender';

export type OzNarx = { narx: number; yaratildi: string; tender: string; valyuta: string; muddatKun: number | null };
export type OzShart = { yetkazishNarx: number | null; tolovSharti: string | null; amalKun: number | null; kafolatOy: number | null; yaratildi: string; tender: string };

export const pozitsiyaKaliti = (nom: string, birlik: string): string =>
  `${nom.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/gi, ' ').trim()}|${birlik.toLowerCase().replace(/[\s.]/g, '')}`;

export function ozTarixi(tafsilotlar: readonly TenderTafsilot[], kompaniyaId: number, joriyRfqId: number): { narxlar: Map<string, OzNarx>; shart: OzShart | null } {
  const narxlar = new Map<string, OzNarx>();
  let shart: OzShart | null = null;
  for (const d of tafsilotlar) {
    if (!d?.rfq || !Array.isArray(d.takliflar) || !Array.isArray(d.qatorlar) || d.rfq.id === joriyRfqId) continue;
    for (const x of d.takliflar) {
      if (x.yetkazuvchi_kompaniya_id !== kompaniyaId || x.holat === 'qaytarildi') continue;
      if (!shart || x.yaratildi > shart.yaratildi) {
        shart = { yetkazishNarx: x.yetkazish_narx, tolovSharti: x.tolov_sharti, amalKun: x.amal_kun, kafolatOy: x.kafolat_oy, yaratildi: x.yaratildi, tender: d.rfq.nom };
      }
      for (const tq of x.qatorlar ?? []) {
        const q = d.qatorlar.find((y) => y.id === tq.rfq_qator_id);
        const narx = Number(tq.narx);
        if (!q || !(narx > 0)) continue;
        const k = `${pozitsiyaKaliti(q.nom, q.birlik)}|${d.rfq.valyuta}`;
        const bor = narxlar.get(k);
        if (!bor || x.yaratildi > bor.yaratildi) narxlar.set(k, { narx, yaratildi: x.yaratildi, tender: d.rfq.nom, valyuta: d.rfq.valyuta, muddatKun: tq.muddat_kun });
      }
    }
  }
  return { narxlar, shart };
}

export const ozNarx = (narxlar: ReadonlyMap<string, OzNarx>, nom: string, birlik: string, valyuta: string): OzNarx | null =>
  narxlar.get(`${pozitsiyaKaliti(nom, birlik)}|${valyuta}`) ?? null;

/** Amal qilish sanasi → kun soni (serverdagi amal_kun). O'tgan yoki noto'g'ri sana — null. */
export function amalKuni(sana: string, bugun: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sana)) return null;
  const k = Math.round((Date.parse(sana) - Date.parse(bugun)) / 86400000);
  return Number.isFinite(k) && k > 0 && k <= 365 ? k : null;
}

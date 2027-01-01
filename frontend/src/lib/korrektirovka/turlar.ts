import type { KorrektirovkaAmal, KorrektirovkaNomzod } from '../../api/t2-korrektirovka';

export type YangiQator = Record<string, unknown>;
/** true — saqlandi. */
export type QoshAmali = (qatorlar: YangiQator[]) => Promise<boolean>;
export type PaketYoz = (amal: KorrektirovkaAmal, malumot: Record<string, unknown>) => Promise<boolean>;

/** Nomzod -> paket qatori. Hajmi noma'lum nomzod tanlanmaydi (0 yozilmaydi). */
export function nomzodQatori(n: KorrektirovkaNomzod): YangiQator {
  return { qator_id: n.qator_id, nom: n.nom, farq_hajm: n.taklif_hajm, asl_farq_hajm: n.tur === 'zamena' ? n.asl_farq_hajm : null, asos_matn: n.sabab, hujjat_id: n.hujjat_id };
}

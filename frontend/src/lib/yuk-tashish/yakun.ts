/** Reys yakuni (t2_yb_p4_yakun_v1) javobi: api chegarasida tekshiriladi. Noma'lum — null (0 emas). */
export type YakunDalil = { id: number; tur: 'yuklash' | 'yetkazish'; yaratildi: string | null };
export type YakunPul = {
  kompaniya_id: number; narx_qqs_siz: number | null; qqs_foiz: number | null;
  obyekt: { id: number; nom: string } | null; xarajat: { id: number; bekor: boolean } | null; yoza_oladi: boolean;
  buyurtma_id: number | null; buyurtma_holat: string | null; yetkazish_narx_bor: boolean;
};
export type ReysYakunMalumot = {
  bron_id: number; holat: string; qadam: string;
  vaqtlar: { qabul: string | null; keldi: string | null; yuklandi: string | null; yetkazildi: string | null };
  dalillar: YakunDalil[]; pul: YakunPul | null;
};

export function yakunTekshir(x: unknown): ReysYakunMalumot {
  const d = x as Partial<ReysYakunMalumot> | null;
  if (!d || typeof d !== 'object' || typeof d.bron_id !== 'number' || !d.vaqtlar || typeof d.vaqtlar !== 'object' || !Array.isArray(d.dalillar)) throw new Error('JAVOB_NOTOGRI');
  if (d.pul != null && (typeof d.pul !== 'object' || typeof d.pul.kompaniya_id !== 'number')) throw new Error('JAVOB_NOTOGRI');
  return { ...d, pul: d.pul ?? null } as ReysYakunMalumot;
}

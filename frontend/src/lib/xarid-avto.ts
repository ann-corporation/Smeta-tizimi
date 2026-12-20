/**
 * Xarid so'rovi va xarid kartasi uchun «bir marta kiritish» yordamchilari (egasi 2026-12-20).
 * Sof funksiyalar: obyektni ish joyidan/oxirgisidan tanlash, smeta materiallarini nom+birlik bo'yicha yig'ish
 * (qoldiq noma'lum bo'lsa — null, 0 emas), omborning kirim tarixidan taklifni tanlash. Hech narsa narx sifatida jimgina saqlanmaydi.
 */
export type ObyektManba = 'ish_joyi' | 'oxirgi' | 'yagona';

export type SaqlashJoyi = Pick<Storage, 'getItem' | 'setItem'>;
const oxirgiKalit = (kompaniyaId: number) => `xarid-oxirgi-obyekt:${kompaniyaId}`;
const joy = (): SaqlashJoyi | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function oxirgiObyektOl(kompaniyaId: number, s: SaqlashJoyi | null = joy()): number | null {
  try { const n = Number(s?.getItem(oxirgiKalit(kompaniyaId))); return Number.isInteger(n) && n > 0 ? n : null; } catch { return null; }
}
export function oxirgiObyektSaqla(kompaniyaId: number, obyektId: number, s: SaqlashJoyi | null = joy()): void {
  try { s?.setItem(oxirgiKalit(kompaniyaId), String(obyektId)); } catch { /* saqlab bo'lmadi — keyingi safar so'raladi */ }
}

/** Ish joyi (workspace) obyekti -> oxirgi ishlatilgan -> yagona obyekt. Ro'yxatda yo'q id tanlanmaydi. */
export function boshObyekt(p: { obyektIdlar: readonly number[]; ishJoyi: number | null; oxirgi: number | null }): { id: number; manba: ObyektManba } | null {
  const bor = new Set(p.obyektIdlar);
  if (p.ishJoyi != null && bor.has(p.ishJoyi)) return { id: p.ishJoyi, manba: 'ish_joyi' };
  if (p.oxirgi != null && bor.has(p.oxirgi)) return { id: p.oxirgi, manba: 'oxirgi' };
  if (p.obyektIdlar.length === 1) return { id: p.obyektIdlar[0], manba: 'yagona' };
  return null;
}

export type HolatMat = { nom: string | null; birlik: string | null; kat: string | null; tur?: string | null; smeta_hajm: number | null; qoldiq_hajm: number | null };
export type MaterialVariant = { nomi: string; birligi: string; smeta: number | null; qoldiq: number | null };

export const nomKalit = (s: string | null | undefined): string => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
// Kategoriya kirill «МАТ» yoki lotin «MAT» bo'lib kelishi mumkin.
const matMi = (kat: string | null): boolean => String(kat ?? '').trim().toUpperCase().replace(/M/g, 'М').replace(/A/g, 'А').replace(/T/g, 'Т') === 'МАТ';

/** Smetadagi materiallar: nom + birlik bo'yicha yig'ilgan hajm va qoldiq (smeta − F2). Biror qator noma'lum bo'lsa — jami noma'lum (null). */
export function materialVariantlari(qatorlar: readonly HolatMat[]): MaterialVariant[] {
  const m = new Map<string, MaterialVariant & { smetaNoma: boolean; qoldiqNoma: boolean }>();
  for (const q of qatorlar) {
    const nomi = String(q.nom ?? '').trim();
    if (!nomi || !matMi(q.kat)) continue;
    const birligi = String(q.birlik ?? '').trim();
    const k = `${nomKalit(nomi)}|${nomKalit(birligi)}`;
    const v = m.get(k) ?? { nomi, birligi, smeta: 0, qoldiq: 0, smetaNoma: false, qoldiqNoma: false };
    if (q.smeta_hajm == null) v.smetaNoma = true; else v.smeta = (v.smeta ?? 0) + q.smeta_hajm;
    if (q.qoldiq_hajm == null) v.qoldiqNoma = true; else v.qoldiq = (v.qoldiq ?? 0) + q.qoldiq_hajm;
    m.set(k, v);
  }
  return [...m.values()].map((v) => ({ nomi: v.nomi, birligi: v.birligi, smeta: v.smetaNoma ? null : v.smeta, qoldiq: v.qoldiqNoma ? null : v.qoldiq }))
    .sort((a, b) => (b.qoldiq ?? -1) - (a.qoldiq ?? -1) || a.nomi.localeCompare(b.nomi));
}

/** Xarid uchun ombor: tanlangan obyektga bog'langan ombor, bo'lmasa kompaniyaning birinchi ombori (taklif manbasi — kirim tarixi). */
export function skladTanla(skladlar: readonly { id: number; obyektlar?: readonly { id?: number; obyekt_id?: number }[] | null }[], obyektId: number | null): number | null {
  if (!skladlar.length) return null;
  if (obyektId != null) {
    const s = skladlar.find((x) => (x.obyektlar ?? []).some((o) => (o.id ?? o.obyekt_id) === obyektId));
    if (s) return s.id;
  }
  return skladlar[0].id;
}

/** Ombor takliflaridan aynan shu nomli materialni topadi (o'xshashini «shu ekan» deb olmaydi). */
export function aniqTaklif<T extends { nomi: string; birligi?: string }>(takliflar: readonly T[], nomi: string, birligi?: string): T | null {
  const k = nomKalit(nomi);
  const bir = birligi ? nomKalit(birligi) : '';
  return takliflar.find((x) => nomKalit(x.nomi) === k && (!bir || !x.birligi || nomKalit(x.birligi) === bir)) ?? null;
}

/**
 * Kompaniya profili va xato turi — sahifa kutubxonalarisiz (React/React Query yo'q): hujjat konteksti (f2-hujjat-kontekst)
 * server tomonda ham yig'iladi. Yozish va hook'lar t2-men.ts da; u shu yerdan qayta eksport qiladi.
 */
export type MenError = Error & { code?: string };
export function toErr(j: { xato?: string; code?: string } | null, status: number): MenError {
  const e = new Error((j && (j.xato || j.code)) || ('HTTP ' + status)) as MenError;
  e.code = (j && j.code) || ('HTTP_' + status);
  return e;
}

export type KompaniyaProfil = {
  id: number; nom: string; kod: string; toliq_nom: string | null; inn: string | null;
  manzil: string | null; rahbar: string | null; telefon: string | null; bank: string | null;
  hisob_raqam: string | null; mfo: string | null; mavqe: string | null; versiya: number;
  stir_holat?: string | null; stir_vaqt?: string | null; stir_sabab?: string | null;
  /** 20270212009900: ixtiyoriy yangi maydonlar (server eski bo'lsa kalitlar umuman kelmaydi). */
  oked?: string | null; rahbar_lavozimi?: string | null; bosh_hisobchi?: string | null;
};
export async function kompaniyaProfilOl(kompaniyaId: number): Promise<KompaniyaProfil> {
  const r = await fetch('/api/company?profile=' + kompaniyaId);
  const j = await r.json().catch(() => null) as { ok?: boolean; profil?: KompaniyaProfil; xato?: string; code?: string } | null;
  if (!r.ok || !j || j.ok !== true) throw toErr(j, r.status);
  return j.profil as KompaniyaProfil;
}

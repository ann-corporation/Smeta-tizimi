/**
 * Token sotib olish uchun schet (B2B hisob raqam): mijoz klienti (/api/schet) va superadmin (/api/boshqaruv: schetlar, rekvizit, schet_holat, rekvizit_saqla).
 * Pul hisobi YO'Q: summa/token serverda paketdan nusxalangan; bu yerda faqat tiplar va chaqiruvlar.
 */
export type SchetTomon = { nom?: string | null; inn?: string | null; mfo?: string | null; hisob_raqam?: string | null; bank?: string | null; manzil?: string | null; direktor?: string | null; narx_qqs_bilan?: boolean; rahbar?: string | null; telefon?: string | null };
export type SchetHolat = 'kutilmoqda' | 'tolandi' | 'bekor';
export type Schet = {
  id: number; raqam: string | null; kompaniya_id: number; paket_kod: string; paket_nom: string; token: number; summa_som: number; qqs_foiz: number | null; holat: SchetHolat;
  bizning: SchetTomon; mijoz: SchetTomon; tolandi_vaqt: string | null; akt_raqam: string | null; bekor_vaqt: string | null; bekor_sabab: string | null; yaratildi: string; kompaniya?: string;
};
export type Rekvizit = { nom: string | null; inn: string | null; mfo: string | null; hisob_raqam: string | null; bank: string | null; manzil: string | null; direktor: string | null; qqs_foiz: number | null; narx_qqs_bilan: boolean; tayyor: boolean };

export const SCHET_HOLAT_NOMI: Record<SchetHolat, string> = { kutilmoqda: 'Kutilmoqda', tolandi: 'Toʻlandi', bekor: 'Bekor qilindi' };

type Xato = { ok: false; error: string; code?: string };
async function json<T>(r: Response): Promise<T | Xato> {
  try { return await r.json() as T; } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

export async function schetlarOl(kompaniyaId: number): Promise<{ ok: true; rekvizitTayyor: boolean; schetlar: Schet[] } | Xato> {
  try {
    const j = await json<{ ok: boolean; rekvizit_tayyor: boolean; schetlar: Schet[]; error?: string }>(await fetch(`/api/schet?kompaniya_id=${kompaniyaId}`));
    if ('ok' in j && j.ok === true && 'schetlar' in j) return { ok: true, rekvizitTayyor: j.rekvizit_tayyor === true, schetlar: j.schetlar ?? [] };
    return { ok: false, error: (j as Xato).error || 'Schetlarni yuklab boʻlmadi' };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

export async function schetYarat(p: { kompaniyaId: number; paketKod: string; operationId: string }): Promise<{ ok: true; id: number; raqam: string | null } | Xato> {
  try {
    const j = await json<{ ok: boolean; id: number; raqam: string | null; error?: string; code?: string }>(await fetch('/api/schet', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: p.kompaniyaId, paket_kod: p.paketKod, operation_id: p.operationId }) }));
    if ('ok' in j && j.ok === true) return { ok: true, id: (j as { id: number }).id, raqam: (j as { raqam: string | null }).raqam ?? null };
    const e = j as Xato; return { ok: false, error: e.error || 'Schet yaratilmadi', code: e.code };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

/** Kompaniya ma'lumotini eksport: 1-bosqich (limit/ruxsat/audit). Muvaffaqiyatli bo'lsa — yuklab olish havolasi. */
export async function eksportBoshla(kompaniyaId: number): Promise<{ ok: true; havola: string } | (Xato & { keyingi?: string })> {
  try {
    const j = await json<{ ok: boolean; id: number; error?: string; code?: string; keyingi?: string }>(await fetch('/api/kompaniya-eksport', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kompaniya_id: kompaniyaId, operation_id: crypto.randomUUID() }) }));
    if ('ok' in j && j.ok === true) return { ok: true, havola: `/api/kompaniya-eksport?id=${(j as { id: number }).id}` };
    const e = j as Xato & { keyingi?: string }; return { ok: false, error: e.error || 'Boshlanmadi', code: e.code, keyingi: e.keyingi };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

/** Ta'minotchilar ro'yxati (id, nom, STIR) va yangisini qo'shish (20270220235000). Bor yozuv o'zgarmaydi. Funksiya yo'q yoki shakl buzuq — null (xarid qo'lda yozib ishlayveradi). */
import { yozAmali, yangiOperationId } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type Taminotchi = { id: number; nom: string; inn: string | null };
export type QoshNatija = { ok: true; id: number; nom: string; mavjud: boolean; taminotchi: boolean } | { ok: false; xato: string };

export function taminotchilarTekshir(n: unknown): Taminotchi[] | null {
  const j = n as { ok?: unknown; qatorlar?: unknown } | null;
  if (!j || j.ok !== true || !Array.isArray(j.qatorlar)) return null;
  const q = j.qatorlar as (Record<string, unknown> | null)[];
  if (q.some((x) => !x || !Number.isSafeInteger(x.id) || typeof x.nom !== 'string')) return null;
  return q.map((x) => ({ id: x!.id as number, nom: x!.nom as string, inn: typeof x!.inn === 'string' ? x!.inn : null }));
}

export async function taminotchilarOl(kompaniyaId: number): Promise<Taminotchi[] | null> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'taminotchilar_v1', kompaniya_id: kompaniyaId }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown } | null;
    return j?.ok ? taminotchilarTekshir(j.natija) : null;
  } catch { return null; }
}

const XATO: Readonly<Record<string, string>> = {
  NOM_KERAK: 'Ta’minotchi nomini yozing.', STIR_NOTOGRI: 'STIR 9 ta raqam bo‘ladi.', STIR_BAND: 'Bu STIR bekor qilingan kartada turibdi. Rahbarga ayting.', PERMISSION_DENIED: 'Bu amal uchun ruxsatingiz yo‘q.',
};
export async function taminotchiQosh(kompaniyaId: number, nom: string, inn: string): Promise<QoshNatija> {
  const r = await yozAmali({ amal: 'taminotchi_qosh_v1', kompaniya_id: kompaniyaId, nom, inn: inn || null, operation_id: yangiOperationId() }) as Record<string, unknown> & { ok: boolean };
  if (r.ok && Number.isSafeInteger(r.id) && typeof r.nom === 'string') return { ok: true, id: r.id as number, nom: r.nom, mavjud: r.mavjud === true, taminotchi: r.taminotchi !== false };
  return { ok: false, xato: XATO[String(r.code ?? '')] ?? 'Ta’minotchi qo‘shilmadi. Qayta urinib ko‘ring.' };
}

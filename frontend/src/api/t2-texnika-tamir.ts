/**
 * Texnika TO va ta'mir mijozi (migratsiya 20270303164100). O'qish — /api/sb `tr_tamir_ol_v1`, yozish — /api/sb-yoz `tr_tamir_yoz_v1` (machinery.write; idempotent operation_id).
 * Yangi mashina — mavjud `transport_mashina_saqla_v1` (t2_tr_mashina): alohida mashina jadvali yo'q. Javob shakli shu yerda tekshiriladi: buzuq ro'yxat — xato, bo'sh ro'yxat emas.
 */
import { yozAmali } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import { mashinaOqi, parkOqi, sanami, type Bandlik, type HisoblagichQaydi, type MashinaKartasi, type OmborChiqim, type ParkMashina, type Tamir, type TexnikaProstoy, type ToYozuv } from '../lib/texnika-tamir/model';

export type TamirXato = { ok: false; code: string; versiya?: number; km?: number | null; motosoat?: number | null };
type So = Record<string, unknown>;
const obyektmi = (x: unknown): x is So => !!x && typeof x === 'object' && !Array.isArray(x);
const royxatmi = (x: unknown): x is So[] => Array.isArray(x) && x.every(obyektmi);
const SHAKL: TamirXato = { ok: false, code: 'SHAKL' };

async function ol<T>(kompaniyaId: number, bolim: string, filtr: So, shakl: (n: So) => T | null): Promise<({ ok: true } & T) | TamirXato> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro: 'tr_tamir_ol_v1', kompaniya_id: kompaniyaId, bolim, filtr }) });
    const j = await r.json().catch(() => null) as So | null;
    if (!j || j.ok !== true) return { ok: false, code: typeof j?.code === 'string' ? j.code : r.status === 403 ? 'PERMISSION_DENIED' : 'XATO' };
    const n = j.natija;
    if (!obyektmi(n)) return SHAKL;
    if (n.ok !== true) return { ok: false, code: typeof n.code === 'string' ? n.code : 'XATO' };
    const v = shakl(n);
    return v ? { ok: true, ...v } : SHAKL;
  } catch { return { ok: false, code: 'NETWORK' }; }
}

export const tamirPark = (k: number) => ol<{ bugun: string; mashinalar: ParkMashina[] }>(k, 'royxat', {}, (n) => {
  const m = parkOqi(n.mashinalar);
  return m && sanami(n.bugun) ? { bugun: n.bugun, mashinalar: m } : null;
});
export const tamirMashina = (k: number, id: number) => ol<MashinaKartasi>(k, 'mashina', { id }, (n) => {
  const m = mashinaOqi(n.mashina);
  if (!m || !sanami(n.bugun) || !royxatmi(n.tamirlar) || !n.tamirlar.every((t) => royxatmi(t.qismlar)) || !royxatmi(n.yozuvlar) || !royxatmi(n.hisoblagich)) return null;
  return { bugun: n.bugun, mashina: m, tamirlar: n.tamirlar as unknown as Tamir[], tamirlar_jami: Number(n.tamirlar_jami), yozuvlar: n.yozuvlar as unknown as ToYozuv[], yozuvlar_jami: Number(n.yozuvlar_jami), hisoblagich: n.hisoblagich as unknown as HisoblagichQaydi[] };
});
export const tamirBandlik = (k: number, dan: string, gacha: string) => ol<{ bugun: string; qatorlar: Bandlik[] }>(k, 'bandlik', { dan, gacha }, (n) => (royxatmi(n.qatorlar) && sanami(n.bugun) && n.qatorlar.every((q) => sanami(q.dan)) ? { bugun: n.bugun, qatorlar: n.qatorlar as unknown as Bandlik[] } : null));
export const tamirChiqimlar = (k: number, qidir: string) => ol<{ jami: number; qatorlar: OmborChiqim[] }>(k, 'chiqimlar', qidir.trim() ? { qidir: qidir.trim() } : {}, (n) => (royxatmi(n.qatorlar) && typeof n.jami === 'number' ? { jami: n.jami, qatorlar: n.qatorlar as unknown as OmborChiqim[] } : null));
export const tamirProstoylar = (k: number) => ol<{ qatorlar: TexnikaProstoy[] }>(k, 'prostoylar', {}, (n) => (royxatmi(n.qatorlar) ? { qatorlar: n.qatorlar as unknown as TexnikaProstoy[] } : null));

export type TamirAmal = 'qoida_saqla' | 'qoida_bekor' | 'to_bajarildi' | 'to_bekor' | 'hisoblagich' | 'tamir_och' | 'tamir_tahrir' | 'tamir_tugat' | 'tamir_bekor' | 'qism_bogla' | 'qism_ajrat';
/** faqat_tarix — ko'rsatkich yozildi, lekin karta o'zgarmadi: keyingi sanada ko'rsatkich bor yoki hisoblagich almashgan. */
export type TamirYozildi = { ok: true; id?: number; mashina_id?: number; faqat_tarix?: boolean };
async function yoz(yuk: So): Promise<TamirYozildi | TamirXato> {
  const r = await yozAmali(yuk) as unknown;
  if (!obyektmi(r)) return SHAKL;
  if (r.ok === true) return r as unknown as TamirYozildi;
  return { ...r, ok: false, code: typeof r.code === 'string' ? r.code : 'NETWORK' };
}
export const tamirYoz = (k: number, amal: TamirAmal, data: So, operationId: string) => yoz({ amal: 'tr_tamir_yoz_v1', kompaniya_id: k, operation_id: operationId, data: { ...data, amal } });
/** Mavjud park RPC si: yangi mashina (yoki eski ro'yxatdagisini parkka olish — texnika_id). */
export const parkMashinaQosh = (k: number, data: { nomi: string; davlat_raqami: string | null; turi: string; yoqilgi_turi: string; texnika_id: number | null }, operationId: string) =>
  yoz({ amal: 'transport_mashina_saqla_v1', kompaniya_id: k, operation_id: operationId, data });

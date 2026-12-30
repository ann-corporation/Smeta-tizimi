/**
 * Shartnoma to'lov shartlari: ushlanma/avans/kafolat parametrlari, server hisobi va yakuniy qabul sanasi.
 * O'qish: /api/sb — `t2_shartnoma` qatori (parametr + versiya), `tolov_zanjir_v1` (hisob), `shartnoma_tolov_qabul_holat_v1` (sana, asos, tarix).
 * Yozish: /api/sb-yoz — `shartnoma_tolov_param_v1`, `shartnoma_tolov_qabul_yoz_v1` (financial.write, versiya, operation_id).
 * Funksiya bazada bo'lmasa — `FUNKSIYA_YOQ`: ekran shu qismni «server yangilanmagan» deb ko'rsatadi, qolgani ishlaydi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { sbOqi, yozAmali, type AktNatija } from './supabase';
import { shartnomaHisobi, tolovParamTekshir, yakuniyQabulTekshir, type ParamKalit, type ShartnomaHisob, type TolovParam, type YakuniyQabul } from '../lib/tolov-zanjir/shart';

export type ShartXato = { ok: false; code: string; error: string };
export type ShartNatija<T> = { ok: true; data: T } | ShartXato;
const shaklXato: ShartXato = { ok: false, code: 'SHAKL', error: 'Server javobi kutilgan shaklda emas' };

async function rpcOqi(soro: string, kompaniyaId: number, shartnomaId: number): Promise<ShartNatija<Record<string, unknown>>> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ soro, kompaniya_id: kompaniyaId, shartnoma_id: shartnomaId }),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; code?: string; error?: string; natija?: { ok?: boolean; code?: string } | null } | null;
    if (!j || j.ok !== true) return { ok: false, code: j?.code ?? 'XATO', error: j?.error ?? 'O‘qib bo‘lmadi' };
    if (!j.natija || typeof j.natija !== 'object') return shaklXato;
    if (j.natija.ok !== true) return { ok: false, code: j.natija.code ?? 'XATO', error: j.natija.code ?? 'O‘qib bo‘lmadi' };
    return { ok: true, data: j.natija as Record<string, unknown> };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export async function tolovParamOl(kompaniyaId: number, shartnomaId: number): Promise<ShartNatija<TolovParam>> {
  const r = await sbOqi<Record<string, unknown>>({
    jadval: 't2_shartnoma', filtr: `id=eq.${shartnomaId}&kompaniya_id=eq.${kompaniyaId}`,
    ustunlar: 'id,versiya,retention_foiz,retention_baza,avans_zachet_foiz,kafolat_oy,yakuniy_qabul_sana', limit: 1,
  });
  if (!r.ok) return { ok: false, code: r.code ?? 'XATO', error: r.error ?? 'O‘qib bo‘lmadi' };
  const p = tolovParamTekshir(r.qatorlar?.[0]);
  return p ? { ok: true, data: p } : shaklXato;
}
/** `data: null` — shartnoma to'lov zanjirida yo'q (faol emas yoki zanjirga kirmaydigan tur). */
export async function shartnomaHisobiOl(kompaniyaId: number, shartnomaId: number): Promise<ShartNatija<ShartnomaHisob | null>> {
  const r = await rpcOqi('tolov_zanjir_v1', kompaniyaId, shartnomaId);
  if (!r.ok) return r;
  const h = shartnomaHisobi(r.data, shartnomaId);
  return h === 'shakl' ? shaklXato : { ok: true, data: h };
}
export async function yakuniyQabulOl(kompaniyaId: number, shartnomaId: number): Promise<ShartNatija<YakuniyQabul>> {
  const r = await rpcOqi('shartnoma_tolov_qabul_holat_v1', kompaniyaId, shartnomaId);
  if (!r.ok) return r;
  const y = yakuniyQabulTekshir(r.data);
  return y ? { ok: true, data: y } : shaklXato;
}

type Yozildi = AktNatija & { code?: string; versiya?: number; ogohlantirish?: string | null };
export type ShartYozish = () => Promise<Yozildi>;
export const tolovParamYoz = (p: { kompaniyaId: number; shartnomaId: number; versiya: number; param: Partial<Record<ParamKalit, number | string | null>>; operationId: string }): Promise<Yozildi> =>
  yozAmali({ amal: 'shartnoma_tolov_param_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, kutilgan_versiya: p.versiya, param: p.param, operation_id: p.operationId });
/** `sana: null` — yozilgan sanani bekor qilish (sabab majburiy). */
export const yakuniyQabulYoz = (p: { kompaniyaId: number; shartnomaId: number; versiya: number; sana: string | null; hujjatRef: string | null; sabab: string | null; operationId: string }): Promise<Yozildi> =>
  yozAmali({ amal: 'shartnoma_tolov_qabul_yoz_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, kutilgan_versiya: p.versiya, sana: p.sana, hujjat_ref: p.hujjatRef, sabab: p.sabab, operation_id: p.operationId });

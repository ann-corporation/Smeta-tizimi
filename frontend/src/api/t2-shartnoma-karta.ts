/**
 * SHARTNOMA KARTASI (WP-17) — to'liq qiymat / yillik limit / ekspertiza qiymati (har biri darajasi bilan), sana manbasi, tender koeffitsienti.
 * O'qish: /api/sb `shartnoma_karta_royxat_v1` (financial.read RPC ichida). Yozish: /api/sb-yoz `shartnoma_karta_saqla_v1` (financial.write).
 * Server hali qo'llanmagan bo'lsa (funksiya yo'q) — `{ ok:false }` qaytadi, karta qolgan bo'limlari bilan ishlayveradi.
 * Bu yerda HECH QANDAY summa hisoblanmaydi: qiymatlar qanday saqlangan bo'lsa, shunday ko'rsatiladi.
 */
import { vaqtliOqish } from './vaqtli-fetch';
import { yangiOperationId, yozAmali, type AktNatija } from './supabase';

export type KartaDaraja = 'ustamasiz' | 'ustamali' | 'qqs_bilan';
export type ShartnomaKartaMaydon = {
  saqlangan: boolean;
  tolik_qiymat: number | string | null; tolik_daraja: KartaDaraja | null;
  yillik_limit: number | string | null; yillik_limit_daraja: KartaDaraja | null;
  ekspertiza_qiymat: number | string | null; ekspertiza_daraja: KartaDaraja | null;
  sana_manba: string | null; sana_tasdiqlagan_actor_id: number | null; sana_tasdiq_vaqt: string | null;
  tender_koef: number | string | null; versiya: number; yangilandi?: string;
};
export type ShartnomaKartaKirish = {
  tolik_qiymat?: string; tolik_daraja?: KartaDaraja; yillik_limit?: string; yillik_limit_daraja?: KartaDaraja;
  ekspertiza_qiymat?: string; ekspertiza_daraja?: KartaDaraja; sana_manba?: string; tender_koef?: string;
};

const DARAJALAR: readonly string[] = ['ustamasiz', 'ustamali', 'qqs_bilan'];
const daraja = (v: unknown): KartaDaraja | null => (typeof v === 'string' && DARAJALAR.includes(v) ? (v as KartaDaraja) : null);
const son = (v: unknown): number | string | null => (typeof v === 'number' || typeof v === 'string' ? v : null);

/** Server javobini chegarada tekshiradi: kutilgan obyekt kelmasa — oddiy xato (sahifani yiqitmaydi). */
export function kartaTekshir(j: unknown): { ok: true; karta: ShartnomaKartaMaydon } | { ok: false; error: string } {
  const n = (j as { natija?: unknown } | null)?.natija as { ok?: boolean; code?: string; karta?: Record<string, unknown> } | undefined;
  if (!n || typeof n !== 'object') return { ok: false, error: 'Shartnoma kartasi o‘qilmadi.' };
  if (n.ok === false) return { ok: false, error: n.code || 'Shartnoma kartasi o‘qilmadi.' };
  const k = n.karta;
  if (!k || typeof k !== 'object') return { ok: false, error: 'Shartnoma kartasi o‘qilmadi.' };
  return { ok: true, karta: {
    saqlangan: k.saqlangan === true,
    tolik_qiymat: son(k.tolik_qiymat), tolik_daraja: daraja(k.tolik_daraja),
    yillik_limit: son(k.yillik_limit), yillik_limit_daraja: daraja(k.yillik_limit_daraja),
    ekspertiza_qiymat: son(k.ekspertiza_qiymat), ekspertiza_daraja: daraja(k.ekspertiza_daraja),
    sana_manba: typeof k.sana_manba === 'string' ? k.sana_manba : null,
    sana_tasdiqlagan_actor_id: typeof k.sana_tasdiqlagan_actor_id === 'number' ? k.sana_tasdiqlagan_actor_id : null,
    sana_tasdiq_vaqt: typeof k.sana_tasdiq_vaqt === 'string' ? k.sana_tasdiq_vaqt : null,
    tender_koef: son(k.tender_koef), versiya: typeof k.versiya === 'number' ? k.versiya : 0,
    yangilandi: typeof k.yangilandi === 'string' ? k.yangilandi : undefined,
  } };
}

export async function shartnomaKartaOl(kompaniyaId: number, shartnomaId: number): Promise<{ ok: true; karta: ShartnomaKartaMaydon } | { ok: false; error: string }> {
  try {
    const r = await vaqtliOqish('/api/sb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ soro: 'shartnoma_karta_royxat_v1', kompaniya_id: kompaniyaId, shartnoma_id: shartnomaId }),
    });
    const j = await r.json() as { ok?: boolean; error?: string };
    if (!j || j.ok === false) return { ok: false, error: j?.error || 'Shartnoma kartasi o‘qilmadi.' };
    return kartaTekshir(j);
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'Tarmoq xatosi' }; }
}

export const shartnomaKartaSaqla = (p: { kompaniyaId: number; shartnomaId: number; malumot: ShartnomaKartaKirish; versiya: number; operationId?: string }): Promise<AktNatija & { versiya?: number; code?: string }> =>
  yozAmali({ amal: 'shartnoma_karta_saqla_v1', kompaniya_id: p.kompaniyaId, shartnoma_id: p.shartnomaId, malumot: p.malumot, kutilgan_versiya: p.versiya, operation_id: p.operationId ?? yangiOperationId() });

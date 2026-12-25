/**
 * Server hali bermasligi mumkin bo'lgan buxgalteriya o'qishlari (20270223 provodka qoidalari). O'qish yo'q / javob shakli
 * boshqacha bo'lsa null — ekran bu bo'limni xatosiz yashiradi (bo'sh ro'yxat yoki 0 deb ko'rsatilmaydi).
 */
import { vaqtliOqish } from './vaqtli-fetch';

export type AktSverkaOz = {
  ok: true; holat: 'hisoblandi' | 'tekshirib_bolmadi'; kontragent: string | null; dan: string; gacha: string;
  ochilish: number | null; aylanma_dt: number | null; aylanma_kt: number | null; yopilish: number | null;
  hujjatlar: Array<{ sana: string; manba_tur: string | null; manba_id: number | null; hujjat: string | null; dt: number; kt: number }>;
};
export type Fakturalanmagan = {
  ok: true;
  qatorlar: Array<{ shartnoma_id: number | null; shartnoma: string | null; obyekt_id: number; obyekt: string | null; fakturalanmagan_soni: number; fakturalanmagan: { ustamali: number | null } | null }>;
};

async function oqi(soro: string, kompaniyaId: number, qosh: Record<string, unknown> = {}, yol = '/api/sb'): Promise<Record<string, unknown> | null> {
  try {
    const r = await vaqtliOqish(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...(soro ? { soro } : {}), kompaniya_id: kompaniyaId, ...qosh }) });
    const j = await r.json() as { ok?: boolean; natija?: Record<string, unknown> };
    return j?.ok === true && j.natija?.ok === true ? j.natija : null;
  } catch { return null; }
}

export async function buxAktSverkaOzOl(kompaniyaId: number, kontragentId: number, dan: string, gacha: string): Promise<AktSverkaOz | null> {
  const n = await oqi('bux_akt_sverka_v1', kompaniyaId, { kontragent_id: kontragentId, dan, gacha });
  return n && Array.isArray(n.hujjatlar) ? n as unknown as AktSverkaOz : null;
}
export async function buxFakturalanmaganOl(kompaniyaId: number): Promise<Fakturalanmagan | null> {
  /* Keshli o'qish (PROVODKA_QOIDALARI «UI shartnomasi»): /api/kesh. */
  const n = await oqi('', kompaniyaId, { rpc: 't2_kesh_bux_fakturalanmagan_v1' }, '/api/kesh');
  return n && Array.isArray(n.qatorlar) ? n as unknown as Fakturalanmagan : null;
}

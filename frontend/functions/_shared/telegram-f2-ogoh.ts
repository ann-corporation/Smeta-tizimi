/**
 * F-2 tasdig'i so'ralganda bot xabariga qo'shiladigan ogohlantirish: shartnoma, ekspertiza, ustama, kelishuvsiz ish.
 * Matn serverdan (`/api/sb` `f2_ogoh_v1` + `matn_til`) F-2 sahifasidagi bilan bir xil keladi. Tasdiq tugmasi har doim qoladi.
 */
import { type TgTil, tgT } from './telegram';
import { botChaqiruv } from './telegram-amal';
import type { BotEnv } from './telegram-toliq-yadro';
import type { F2OgohMatnlari } from '../../src/lib/korrektirovka/matn';
import { onRequest as middleware } from '../api/_middleware';
import { onRequestPost as sbPost } from '../api/sb';

/** Telegram xabari 4096 belgi: tasdiq savoli va tugma izohi uchun joy qoladi. */
const SIGIM = 2800;
export const OGOH_KUTISH = 8000;

export function f2OgohMatni(til: TgTil, m: F2OgohMatnlari, sigim = SIGIM): string {
  const bloklar = [
    ...m.ogohlar.map((o) => [`⚠️ ${o.sarlavha}.`, o.matn, ...o.qismlar.map((q) => `• ${q}`), ...(o.manba ? [tgT('Manba: {v}', til, { v: o.manba })] : []), o.qadam].join('\n')),
    ...m.tekshirilmadi,
  ];
  const olindi: string[] = [];
  let uzunlik = 0;
  for (const b of bloklar) { if (uzunlik + b.length + 2 > sigim) break; olindi.push(b); uzunlik += b.length + 2; }
  const qoldi = bloklar.length - olindi.length;
  if (qoldi > 0) olindi.push(tgT('Yana {n} ta ogohlantirish F-2 sahifasida.', til, { n: qoldi }));
  return olindi.join('\n\n');
}

/** Ogohlantirish matni; aytadigan narsa bo'lmasa (yoki bu bazada yoqilmagan bo'lsa) null. O'qilmasa yoki kechiksa shuni aytadi, jim o'tmaydi. */
export async function f2OgohXabari(env: BotEnv, uid: number, til: TgTil, kid: number, oid: number, aktId: number, kutish = OGOH_KUTISH): Promise<string | null> {
  const oqilmadi = tgT('Shartnoma va ekspertiza chegarasi tekshirilmadi. Tasdiqlashdan oldin F-2 sahifasida ko‘ring.', til);
  let vaqt: ReturnType<typeof setTimeout> | undefined;
  const kech = new Promise<null>((ha) => { vaqt = setTimeout(() => ha(null), kutish); });
  try {
    const r = await Promise.race([kech, botChaqiruv<{ ok?: boolean; code?: string; natija?: { ok?: boolean; code?: string; matnlar?: F2OgohMatnlari } | null }>(env, uid,
      { api: 'sb', json: { soro: 'f2_ogoh_v1', kompaniya_id: kid, obyekt_id: oid, akt_id: aktId, matn_til: til } }, middleware, sbPost)]);
    if (r?.body?.code === 'FUNKSIYA_YOQ') return null;
    const m = r?.status === 200 && r.body?.ok ? r.body.natija?.matnlar : null;
    return m ? f2OgohMatni(til, m) || null : oqilmadi;
  } catch { return oqilmadi; } finally { clearTimeout(vaqt); }
}

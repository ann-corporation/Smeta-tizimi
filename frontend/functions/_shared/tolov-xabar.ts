/**
 * tolov-xabar.ts — token to'lov so'rovi (t2_tolov_sorov) yaratilganda superadminlarga Telegram xabari.
 *
 * Mavjud yo'l: t2_telegram_manzil_v1 (foydalanuvchi -> chat, 'signal' roziligi) + xabarYubor (monitor.ts bilan bir xil). Yangi kanal YO'Q.
 * Navbat bazada (t2_tolov_sorov_xabar_navbat_v1): so'rov 15 daqiqa band qilinadi, ko'pi bilan 3 urinish, yuborilgach qayta ketmaydi.
 * Chaqiruvchilar: sb-yoz (so'rov yaratilgach, fonda) va /api/telegram/monitor {tolov:true} (zaxira, GitHub monitor.yml).
 * Xabarda faqat summa, kompaniya nomi va usul (karta/chek ma'lumoti YO'Q). Superadmin tasdiqlashi: Boshqaruv -> To'lovlar (t2_tolov_hal_qil_v1).
 */
import { type TgEnv, saytUrl, tgRpc, tokenBormi, xabarYubor } from './telegram';

export type TolovSorovXabarEnv = TgEnv & { MONITOR_EGASI_ID?: string };
export type TolovSorovQator = { id: number; summa_som: number | string; token: number | string; usul: string; paket?: string | null; kompaniya_id: number; kompaniya?: string | null };

const USUL: Record<string, string> = { otkazma: 'bank o‘tkazmasi', payme: 'Payme', click: 'Click' };

/** Butun sonni 100 000 ko'rinishida (oddiy bo'shliq). */
const guruh = (v: number | string) => {
  const x = Math.round(Number(v));
  return Number.isFinite(x) ? String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '—';
};

/** Sof: superadmin uchun xabar matni (o'zbek lotin). */
export function tolovXabarMatni(s: TolovSorovQator, sayt: string): string {
  return [
    `Token sotib olish so‘rovi #${s.id}`,
    `Summa: ${guruh(s.summa_som)} so‘m (${guruh(s.token)} token)`,
    `Kompaniya: ${s.kompaniya ? s.kompaniya : '#' + s.kompaniya_id}`,
    `Usul: ${USUL[s.usul] ?? s.usul}`,
    `Tasdiqlash: ${sayt}/admin/boshqaruv → Toʻlovlar`,
  ].join('\n');
}

export type TolovXabarNatija = { navbat: number; yuborildi: number; xato: number };

/**
 * Navbatdagi so'rovlar uchun superadminlarga (+ MONITOR_EGASI_ID) xabar. Kamida bitta qabul qiluvchiga yetsa — «yuborildi»,
 * hech kimga yetmasa — navbatga qaytadi (3 urinishgacha). Hech qachon xato tashlamaydi.
 */
export async function tolovSorovlarXabar(env: TolovSorovXabarEnv): Promise<TolovXabarNatija> {
  const bosh: TolovXabarNatija = { navbat: 0, yuborildi: 0, xato: 0 };
  try {
    if (!tokenBormi(env) || !env.SUPABASE_URL || !env.SUPABASE_KEY) return bosh;
    const nv = await tgRpc<{ ok?: boolean; sorovlar?: TolovSorovQator[]; superadminlar?: unknown[] }>(env, 't2_tolov_sorov_xabar_navbat_v1', { p_limit: 10 });
    if (!nv?.ok || !Array.isArray(nv.sorovlar) || nv.sorovlar.length === 0) return bosh;
    const qabul = new Set<number>();
    for (const x of nv.superadminlar ?? []) { const n = Number(x); if (Number.isSafeInteger(n) && n > 0) qabul.add(n); }
    const egasi = Number(env.MONITOR_EGASI_ID);
    if (Number.isSafeInteger(egasi) && egasi > 0) qabul.add(egasi);
    const chatlar = new Set<number>();
    for (const id of qabul) {
      const m = await tgRpc<{ ok?: boolean; yuborish?: boolean; chat_id?: number }>(env, 't2_telegram_manzil_v1', { p_foydalanuvchi_id: id, p_tur: 'signal' });
      if (m?.ok && m.yuborish && Number.isSafeInteger(m.chat_id)) chatlar.add(m.chat_id as number);
    }
    const sayt = saytUrl(env);
    const yaxshi: number[] = []; const yomon: number[] = [];
    for (const s of nv.sorovlar.slice(0, 10)) {
      bosh.navbat++;
      let yetdi = false;
      for (const chat of chatlar) { if (await xabarYubor(env, chat, tolovXabarMatni(s, sayt))) yetdi = true; }
      (yetdi ? yaxshi : yomon).push(Number(s.id));
    }
    if (yaxshi.length) await tgRpc(env, 't2_tolov_sorov_xabar_natija_v1', { p_idlar: yaxshi, p_yuborildi: true });
    if (yomon.length) await tgRpc(env, 't2_tolov_sorov_xabar_natija_v1', { p_idlar: yomon, p_yuborildi: false });
    bosh.yuborildi = yaxshi.length; bosh.xato = yomon.length;
    return bosh;
  } catch { return bosh; }
}

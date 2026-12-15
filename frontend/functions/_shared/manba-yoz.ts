/**
 * manba-yoz.ts - yangi ro'yxatdan keyin first-touch manbani yozish (barcha ro'yxat yo'llari: Google, Telegram, telefon/taklif, email kod,
 * email+parol, Android/Windows ilova). Manba yuki: so'rov tanasidagi `manba` (mijoz yuborgan) yoki `qurai_manba` cookie (brauzer o'zi yuboradi);
 * ilova - `X-Smeta-Desktop-Version` sarlavhasi (install referrer o'qilmaydi). Hammasi serverda tekshiriladi va kanal serverda aniqlanadi.
 * Best-effort: xato ro'yxatni HECH QACHON to'smaydi. Faqat bazadagi service_role funksiyasi (t2_royxat_manba_yoz_v1) chaqiriladi.
 */
import { manbaCookieOqi, manbaTozala, type ManbaYuk } from '../../src/lib/manba/manba-server';
import { supabaseBaseUrl } from './supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string };

/** Ilova (Android/Windows) so'rovlari shu sarlavhani yuboradi (android-native ApiClient.VERSION_HEADER). */
export const ILOVA_SARLAVHA = 'X-Smeta-Desktop-Version';

/** So'rov + tanadan tozalangan manba yuki. */
export function manbaYukiOl(request: Request, tana?: unknown): ManbaYuk {
  const t = tana && typeof tana === 'object' ? (tana as Record<string, unknown>).manba : undefined;
  const raw = t && typeof t === 'object' ? t : manbaCookieOqi(request.headers.get('Cookie'));
  let ownHost = 'qurai.uz'; try { ownHost = new URL(request.url).hostname; } catch { /* sukut */ }
  return manbaTozala({ raw, ilovaSarlavha: request.headers.get(ILOVA_SARLAVHA), ownHost: ownHost === 'localhost' ? 'qurai.uz' : ownHost });
}

/** Yangi foydalanuvchining manbasini yozadi (id yoki login bo'yicha). Hech qachon throw qilmaydi. */
export async function manbaniYoz(env: Env, request: Request, tana: unknown, kim: { foydalanuvchi_id?: number | null; login?: string | null }): Promise<boolean> {
  try {
    if (!env.SUPABASE_URL || !env.SUPABASE_KEY) return false;
    const id = Number.isSafeInteger(kim.foydalanuvchi_id) && Number(kim.foydalanuvchi_id) > 0 ? Number(kim.foydalanuvchi_id) : null;
    const login = id == null && kim.login ? String(kim.login).slice(0, 120) : null;
    if (id == null && !login) return false;
    const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/t2_royxat_manba_yoz_v1', {
      method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_foydalanuvchi_id: id, p_login: login, p_manba: manbaYukiOl(request, tana) }),
      signal: AbortSignal.timeout(4000),
    });
    return r.ok;
  } catch { return false; }
}

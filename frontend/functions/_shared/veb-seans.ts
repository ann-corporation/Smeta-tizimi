/**
 * Veb sessiyalar (Telegram «Qurilmalar» kabi): cookie — imzolangan, holatsiz; uning yagona shaxsiyati — ichidagi tasodifiy `jti`.
 * Bu modul: (1) har sessiyani bazada ro'yxatga oladi (faqat sha256(jti), brauzer/OS so'z bilan), (2) egasi yopgan sessiyani aniqlaydi.
 *
 * Qanchalik tez kuchga kiradi: tekshiruv har so'rovda bazaga BORMAYDI — har sessiya uchun isolate xotirasida 60 s keshlanadi
 * (roleAuthority vakolat keshi bilan bir xil). Sessiya yopilsa, shu isolate keshni darhol tozalaydi; boshqa isolate'lar eng ko'pi
 * bilan VEB_KESH_MS (60 s) ichida biladi. Baza vaqtincha javob bermasa — sessiya YAROQLI deb qoladi (fail-open) va VEB_XATO_QAYTA_MS dan keyin qayta so'raladi:
 * bu qatlam faqat qo'shimcha rad etish, baza sekinlashganda hammani 503 bilan chiqarib yubormasligi kerak. Yopilgani ma'lum sessiya yopiqligicha qoladi;
 * butun hisob bo'yicha chiqarish (sessiya_bekor_dan, roleAuthority) avvalgidek fail-closed. Migratsiya qo'llanmagan bo'lsa (RPC yo'q) — hech narsa o'zgarmaydi: sessiya yaroqli (5 min keshlanadi).
 * Cookie imzosi/muddati/roleAuthority tekshiruvlari O'ZGARMAGAN: bu faqat QO'SHIMCHA rad etish.
 */
import { SESSIYA_MUDDAT_MS, tekshir } from './auth';
import { bffDeviceId, deviceHash, type DesktopEnv } from './desktop-device';
import { supabaseBaseUrl } from './supabase-url';

export const VEB_KESH_MS = 60_000;
export const VEB_YOQ_KESH_MS = 300_000;
export const VEB_XATO_QAYTA_MS = 15_000;
const BEKOR_KESH_MS = 600_000;
const RPC_MUDDAT_MS = 3000;

/** Login/chiqish yo'llari: eski (yopilgan) cookie bilan ham ishlashi kerak — aks holda foydalanuvchi qayta kira olmay qoladi. */
const ISTISNO_YOL = /^\/api\/(kirish|chiqish|royxat|ilova-kirish|telegram\/|mobil\/)/;

/** sha256('veb-seans:' + jti): bazaga shu yoziladi, jti ning o'zi hech qachon. */
export const seansHash = (jti: string) => deviceHash('veb-seans:' + jti);

/** User-Agent → oddiy so'zlar (brauzer, tizim). Noma'lum bo'lsa null. */
export function qurilmaSozlari(ua: string | null | undefined): { brauzer: string | null; os: string | null } {
  const s = ua ?? '';
  const brauzer = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /Firefox\/|FxiOS/.test(s) ? 'Firefox'
    : /Chrome\/|CriOS/.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : null;
  const os = /Windows/.test(s) ? 'Windows' : /Android/.test(s) ? 'Android' : /iPhone|iPad|iPod/.test(s) ? 'iOS'
    : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /CrOS/.test(s) ? 'ChromeOS' : /Linux/.test(s) ? 'Linux' : null;
  return { brauzer, os };
}

type Holat = 'ok' | 'bekor';
const kesh = new Map<string, { vaqt: number; holat: Holat }>();
const uchishda = new Map<string, Promise<Holat | 'xato'>>();
let yoqVaqt = 0; // migratsiya qo'llanmagan deb bilingan vaqt

export function vebKeshTozala(foydalanuvchiId?: number) {
  if (foydalanuvchiId == null) { kesh.clear(); yoqVaqt = 0; return; }
  for (const k of [...kesh.keys()]) if (k.startsWith(foydalanuvchiId + ':')) kesh.delete(k);
}

class RpcYoq extends Error {}
async function rpc(env: DesktopEnv, nom: string, args: Record<string, unknown>): Promise<Record<string, unknown>> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY, Authorization: 'Bearer ' + env.SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args), signal: AbortSignal.timeout(RPC_MUDDAT_MS),
  });
  if (r.status === 404) throw new RpcYoq(); // PostgREST: funksiya yo'q (PGRST202) — migratsiya hali qo'llanmagan
  if (!r.ok) throw new Error('VEB_SEANS_DB');
  const j: unknown = await r.json();
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('VEB_SEANS_DB_INVALID');
  return j as Record<string, unknown>;
}

/**
 * Cookie sessiyasi egasi tomonidan yopilganmi? 'ok' | 'bekor' | 'xato'.
 * Cookie bo'lmasa/yaroqsiz bo'lsa/native (Authorization)/WebView-bilet cookie bo'lsa — 'ok' (ularni boshqa tekshiruvlar hal qiladi).
 */
export async function vebSeansTekshir(request: Request, env: DesktopEnv): Promise<Holat | 'xato'> {
  // Native app: the BFF rebuilds an internal request with a server-minted cookie (fresh jti every time) — never a web session.
  if (request.headers.has('Authorization') || bffDeviceId(request)) return 'ok';
  const cookie = request.headers.get('Cookie');
  if (!cookie || !cookie.includes('sess=')) return 'ok';
  let yol = '';
  try { yol = new URL(request.url).pathname; } catch { return 'ok'; }
  if (ISTISNO_YOL.test(yol)) return 'ok';
  if (Date.now() - yoqVaqt < VEB_YOQ_KESH_MS) return 'ok';
  const sess = await tekshir(cookie, env.SESSIYA_KALIT) as (Awaited<ReturnType<typeof tekshir>> & { wd?: unknown }) | null;
  if (!sess || typeof sess.wd === 'string') return 'ok';
  const uid = sess.foydalanuvchi_id;
  if (!Number.isSafeInteger(uid) || !uid || uid <= 0 || typeof sess.jti !== 'string' || !sess.jti) return 'ok';
  const key = uid + ':' + sess.jti;
  const k = kesh.get(key);
  const hozir = Date.now();
  if (k && hozir - k.vaqt < (k.holat === 'bekor' ? BEKOR_KESH_MS : VEB_KESH_MS)) return k.holat;
  let p = uchishda.get(key);
  if (!p) {
    const { brauzer, os } = qurilmaSozlari(request.headers.get('User-Agent'));
    p = (async (): Promise<Holat | 'xato'> => {
      try {
        const r = await rpc(env, 't2_veb_seans_holat_v1', { p_actor_id: uid, p_seans_hash: await seansHash(sess.jti), p_brauzer: brauzer, p_os: os, p_iat: sess.exp - SESSIYA_MUDDAT_MS, p_exp: sess.exp });
        // ok:false (hisob faol emas va h.k.) — qaror roleAuthority'da; bu yerda sessiyani yopilgan deb HISOBLAMAYMIZ.
        const holat: Holat = r.ok === true && r.bekor === true ? 'bekor' : 'ok';
        if (kesh.size > 5000) kesh.clear();
        kesh.set(key, { vaqt: Date.now(), holat });
        return holat;
      } catch (e) {
        if (e instanceof RpcYoq) { yoqVaqt = Date.now(); return 'ok'; }
        // Baza xatosi: yopilgani ma'lum sessiya yopiq qoladi; qolgani yaroqli, qisqa muddatdan keyin qayta so'raladi (bazani urib tashlamaslik uchun).
        if (kesh.get(key)?.holat === 'bekor') return 'bekor';
        kesh.set(key, { vaqt: Date.now() - VEB_KESH_MS + VEB_XATO_QAYTA_MS, holat: 'ok' });
        return 'ok';
      } finally { uchishda.delete(key); }
    })();
    uchishda.set(key, p);
  }
  return p;
}

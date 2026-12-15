/**
 * rozilik.ts - huquqiy rozilik (clickwrap) daftari bilan ishlash: ro'yxat oqimlari (Google, Telegram, email kod, taklif, email+parol) va /api/rozilik.
 * Daftar: t2_royxat_rozilik (INSERT-ONLY, 20270212004975). Yozish FAQAT serverda (service_role RPC): kanal, IP xeshi va qurilma belgisi serverda aniqlanadi,
 * matn xeshi bazadagi joriy versiyadan olinadi - mijoz faqat "men qabul qildim" va ko'rgan versiya raqamlarini yuboradi.
 * Yangi hisob yaratilganda yozish best-effort (xato ro'yxatni to'smaydi; baribir kirgandan keyin to'sib turuvchi darvoza rozilikni so'raydi).
 */
import versiyalar from '../../src/lib/huquqiy/versiyalar.generated.json';
import { REKVIZIT } from '../../src/lib/sayt/rekvizit';
import { ILOVA_SARLAVHA } from './manba-yoz';
import { type KirishEnv, ipBelgi, sbRpc } from './kirish-emailsiz';

export const HUJJAT_KODLARI = ['shartlar', 'maxfiylik', 'shaxsiy_malumot'] as const;
export type HujjatKodi = (typeof HUJJAT_KODLARI)[number];
export type Kanal = 'web' | 'android' | 'windows';
export type RozilikYuk = { versiyalar: Record<HujjatKodi, string> };

/** Deploy bilan kelgan joriy versiyalar (baza ham shuni tekshiradi; mos kelmasa VERSIYA_ESKIRGAN). */
export function paketVersiyalari(): Record<HujjatKodi, string> {
  const v = versiyalar as Record<HujjatKodi, { versiya: string }>;
  return { shartlar: v.shartlar.versiya, maxfiylik: v.maxfiylik.versiya, shaxsiy_malumot: v.shaxsiy_malumot.versiya };
}

/** Ilova (Android/Windows) `X-Smeta-Desktop-Version` yuboradi; qolgani - veb. Kanal mijoz so'zidan EMAS, sarlavhadan aniqlanadi. */
export function kanalAniqla(req: Request): Kanal {
  if (!req.headers.get(ILOVA_SARLAVHA)) return 'web';
  return /android/i.test(req.headers.get('User-Agent') || '') ? 'android' : 'windows';
}

/**
 * So'rov tanasidagi `rozilik`: uchala katakcha ANIQ `true` bo'lsagina yaroqli (belgilanmagan = rozilik yo'q). Versiyalar - mijoz ko'rgan matnniki;
 * ko'rsatilmasa deploy paketidagi joriy versiya olinadi.
 */
export function rozilikYukiOl(tana: unknown): RozilikYuk | null {
  const r = tana && typeof tana === 'object' ? (tana as Record<string, unknown>).rozilik : null;
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  if (!HUJJAT_KODLARI.every((k) => o[k] === true)) return null;
  const v = (o.versiyalar && typeof o.versiyalar === 'object' ? o.versiyalar : {}) as Record<string, unknown>;
  const joriy = paketVersiyalari();
  const out = {} as Record<HujjatKodi, string>;
  for (const k of HUJJAT_KODLARI) out[k] = typeof v[k] === 'string' && /^\d{4}-\d{2}-\d{2}(-[a-z0-9]+)?$/.test(v[k] as string) ? (v[k] as string) : joriy[k];
  return { versiyalar: out };
}

const uaQisqa = (req: Request) => (req.headers.get('User-Agent') || '').slice(0, 160) || null;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Rozilikni yozadi (yangi hisob yoki darvoza). Hech qachon throw qilmaydi; natija - baza javobi yoki xato kodi. */
export async function rozilikniYoz(env: KirishEnv, req: Request, kim: { foydalanuvchi_id?: number | null; login?: string | null }, yuk: RozilikYuk, operationId?: string | null) {
  try {
    const id = Number.isSafeInteger(kim.foydalanuvchi_id) && Number(kim.foydalanuvchi_id) > 0 ? Number(kim.foydalanuvchi_id) : null;
    const login = id == null && kim.login ? String(kim.login).slice(0, 120) : null;
    if (id == null && !login) return { ok: false as const, code: 'FOYDALANUVCHI_KERAK', status: 400, data: null };
    const r = await sbRpc<Record<string, unknown>>(env, 't2_royxat_rozilik_yoz_v1', {
      p_foydalanuvchi_id: id, p_versiyalar: yuk.versiyalar, p_kanal: kanalAniqla(req), p_rejim: REKVIZIT.rejim,
      p_ip_belgi: await ipBelgi(req), p_user_agent: uaQisqa(req), p_operation_id: operationId && UUID.test(operationId) ? operationId : null, p_login: login,
    });
    return { ok: r.status >= 200 && r.status < 300 && r.data?.ok === true, code: String(r.data?.code ?? (r.status === 404 ? 'MIGRATSIYA_YOQ' : 'XATO')), status: r.status, data: r.data };
  } catch { return { ok: false as const, code: 'XATO', status: 502, data: null }; }
}

export async function rozilikQaytar(env: KirishEnv, req: Request, uid: number, operationId: string | null) {
  const r = await sbRpc<Record<string, unknown>>(env, 't2_royxat_rozilik_qaytar_v1', {
    p_foydalanuvchi_id: uid, p_kanal: kanalAniqla(req), p_rejim: REKVIZIT.rejim, p_ip_belgi: await ipBelgi(req), p_user_agent: uaQisqa(req),
    p_operation_id: operationId && UUID.test(operationId) ? operationId : null,
  });
  return { ok: r.status >= 200 && r.status < 300 && r.data?.ok === true, status: r.status, data: r.data };
}

export async function rozilikHolatOl(env: KirishEnv, uid: number) {
  return sbRpc<Record<string, unknown>>(env, 't2_royxat_rozilik_holat_v1', { p_foydalanuvchi_id: uid });
}

/** Hujjat sahifasi havolasi (til bo'yicha): /sinov-shartlar yoki /ru/sinov-shartlar. */
export const hujjatHavolalari = () => {
  const v = versiyalar as Record<HujjatKodi, { sahifa: string }>;
  return Object.fromEntries(HUJJAT_KODLARI.map((k) => [k, v[k].sahifa])) as Record<HujjatKodi, string>;
};

/** Yangi hisob yaratilgan joyda chaqiriladi (manbaniYoz yonida): so'rovda rozilik (3 katakcha) bo'lsa daftarga yozadi; yo'q bo'lsa hech narsa (darvoza keyin so'raydi). */
export async function rozilikniYozAgarBor(env: KirishEnv, req: Request, tana: unknown, kim: { foydalanuvchi_id?: number | null; login?: string | null }): Promise<void> {
  const yuk = rozilikYukiOl(tana);
  if (!yuk) return;
  const op = tana && typeof tana === 'object' && typeof (tana as Record<string, unknown>).operation_id === 'string' ? String((tana as Record<string, unknown>).operation_id) : null;
  await rozilikniYoz(env, req, kim, yuk, op);
}

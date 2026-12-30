/**
 * Rol → o'z ishchi bosh sahifasi (tizim xaritasi tadqiqoti 03, P3 / M9).
 *
 * YAGONA manba: kirish sahifasi (parol va Google) hamda `/admin` indeksi shu funksiyani chaqiradi.
 * Avval kirish PTO/admin/buxgalter/prorabni `/admin/test/obyektlar` («SINOV» qobig'i) ga, boss/rahbarni
 * `/boss` redirectiga yuborardi, buyurtmachi/pudratchi/usta/omborchi esa hech qayerga yo'naltirilmasdi.
 *
 * Yo'llar — haqiqiy (redirect emas) production sahifalar. Rol bu yerda yo'q bo'lsa yoki uning ruxsatlari
 * bosh sahifani ochmasa — `ZAXIRA_BOSH_SAHIFA` (Ish joylarim: hamma a'zoda `company.read` bor).
 */
import { routePermission } from '../company-authorization/route-permission';

export const ZAXIRA_BOSH_SAHIFA = '/admin/ish-joylarim';

/** Mavjud foydalanuvchi kirgach boradigan manzil: kompaniya-aware indeks (RolBoshSahifa) — u joriy kompaniyadagi
 *  effektiv rol va ruxsat bo'yicha `rolBoshSahifasi` ni qo'llaydi. Kirish sahifasi rolni O'ZI hal qilmaydi. */
export const MAVJUD_FOYDALANUVCHI_KIRISH = '/admin';

/** Yangi o'zi ro'yxatdan o'tgan hisob (a'zoliksiz): ishga kirishning YAGONA ko'rinadigan qadami — birinchi kompaniyasini O'ZI darhol
 *  ochadi (#404, `t2_kompaniya_ozi_och_v1`; tasdiq kutilmaydi) yoki direktor taklifi. Faqat QO'SHIMCHA kompaniya — STIR bilan so'rov
 *  (platforma administratori tasdiqlaydi). Tokenlar sahifasi kompaniyasiz ishlamaydi. */
export const YANGI_HISOB_KIRISH = '/admin/kompaniya';

const ROL_BOSH_SAHIFA: Readonly<Record<string, string>> = {
  /* Navigatsiya oqimi (2026-11-11): admin/superadmin ham rahbar paneliga (avval Obyektlar sahifasiga tushardi). */
  superadmin: '/admin/dashboard',
  admin: '/admin/dashboard',
  pto: '/admin/obyektlar',
  bugalter: '/admin/moliya',
  prorab: '/admin/obyektlar',
  boss: '/admin/pult',
  rahbar: '/admin/pult',
  buyurtmachi: '/admin/zakazchik',
  usta: '/admin/fakt',
  brigadir: '/admin/fakt',
  omborchi: '/admin/logistika',
  taminotchi: '/admin/logistika',
  mexanik: '/admin/erp',
  kadr: '/admin/hr',
  inspektor: '/admin/nazorat',
  loyihachi: '/admin/loyihachi',
  /* O'z ekrani bor rollar (2026-12-23): /admin/bugun rolga qarab ochiladi (tomonProfil.bugunEkrani). */
  haydovchi: '/admin/haydovchi',
  qorovul: '/admin/bugun',
  ishchi: '/admin/bugun',
  mehnat_muhofaza: '/admin/bugun',
  laborant: '/admin/laboratoriya',
  sifat: '/admin/nazorat',
  dispetcher: '/admin/logistika',
  /* Idora rollari (20270303210000). */
  bosh_muhandis: '/admin/bugun',
  smetachi: '/admin/smeta-studio',
  kassir: '/admin/bugun',
  geodezist: '/admin/bugun',
};

/** Joriy kompaniya konteksti bo'yicha bosh sahifa (RolBoshSahifa ishlatadi). Kompaniya tanlanmagan (global rejim,
 *  ko'p kompaniya/tanlov yo'q) — Ish joylarim: u yerda kompaniya tanlanadi. */
export function kontekstBoshSahifasi(k: { superadmin: boolean; joriy: { rol?: string; permissions?: string[] } | null }): string {
  if (!k.joriy) return ZAXIRA_BOSH_SAHIFA;
  return k.superadmin ? rolBoshSahifasi('superadmin') : rolBoshSahifasi(k.joriy.rol, k.joriy.permissions);
}

/**
 * @param rol          kompaniyadagi (yoki kirishdagi) rol
 * @param permissions  joriy kompaniyadagi capability ro'yxati; berilsa, bosh sahifa ruxsati tekshiriladi
 */
export function rolBoshSahifasi(rol?: string | null, permissions?: readonly string[] | null): string {
  const yol = (rol && ROL_BOSH_SAHIFA[rol]) || ZAXIRA_BOSH_SAHIFA;
  if (permissions && !permissions.includes(routePermission(yol))) return ZAXIRA_BOSH_SAHIFA;
  return yol;
}

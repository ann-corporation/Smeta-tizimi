/**
 * Darvoza navbati: yozuv AVVAL telefonga saqlanadi, keyin yuboriladi (usta navbati bilan bir xil mexanizm, alohida ombor).
 * Umumiy telefon: har yozuvda egasi (aktorId) bor — boshqa odam kirsa uning nomidan yuborilmaydi, egasi qaytib kirguncha turadi.
 */
import { darvozaYoz, fotoYukla, kunXatoYoz } from '../../api/t2-darvoza';
import { yangiOperationId } from '../../api/supabase';
import { navbatOmbori, navbatniYubor, type NavbatOmbor, type NavbatYozuv, type SyncHisobot, type YuborNatija } from '../usta/navbat';
import { raqamTozala, xavfliTur } from './mantiq';
import type { YangiYozuv } from './tur';

export const DARVOZA_DB = 'qurai-darvoza-navbat';
/** Shuncha marta server xatosidan keyin yozuv chetga olinadi: bitta buzuq yozuv qolganlarini ushlab turmasin. */
export const MAX_URINISH = 6;
/** Yozuvning o'zi emas, sharoit sababli xato: keyinroq o'tadi. */
const VAQTINCHA = /^(NETWORK|SERVER_YANGILANMAGAN|AUTH_REQUIRED|JAVOB_NOTOGRI|R2_YOQ|HTTP_(0|401|408|429|5\d\d))$/;

export const ombor = (): NavbatOmbor => navbatOmbori(DARVOZA_DB);
export const ozimniki = (y: NavbatYozuv, aktorId: number): boolean => y.payload.aktorId === aktorId;

export function yangiNavbatYozuvi(k: { kompaniyaId: number; obyektId: number; aktorId: number; yozuv: YangiYozuv; foto?: Blob | null; hozir?: number }): NavbatYozuv {
  const hozir = k.hozir ?? Date.now();
  return { id: yangiOperationId(), tur: 'darvoza', kompaniyaId: k.kompaniyaId, obyektId: k.obyektId, payload: { ...k.yozuv, ...(k.yozuv.raqam ? { raqam: raqamTozala(k.yozuv.raqam) } : {}), vaqt: new Date(hozir).toISOString(), aktorId: k.aktorId },
    foto: k.foto ?? null, fotoOperationId: k.foto ? yangiOperationId() : undefined, yaratildi: hozir, urinish: 0, xato: null };
}

/** Ishchi: «bu kun noto'g'ri yozilgan» — shu odamning navbatida, aloqa bo'lmasa keyin ketadi. */
export const kunXatoNavbati = (k: { kompaniyaId: number; aktorId: number; sana: string; matn: string }): NavbatYozuv =>
  ({ id: yangiOperationId(), tur: 'darvoza', kompaniyaId: k.kompaniyaId, obyektId: 0, payload: { kunXato: k.sana, matn: k.matn, aktorId: k.aktorId }, foto: null, yaratildi: Date.now(), urinish: 0, xato: null });

export async function bittasiniYubor(y: NavbatYozuv): Promise<YuborNatija> {
  const rad = (code: string): YuborNatija => VAQTINCHA.test(code) || (code === 'SERVER_XATO' && y.urinish + 1 < MAX_URINISH) ? { ok: false, qayta: true, xato: code } : { ok: false, qayta: false, xato: code };
  const { aktorId: _egasi, ...data } = y.payload;
  if (typeof data.kunXato === 'string') { const k = await kunXatoYoz(y.kompaniyaId, y.id, { sana: data.kunXato, matn: String(data.matn ?? '') }); return k.ok ? { ok: true } : rad(k.code); }
  const yuk: Record<string, unknown> = { ...data };
  if (y.foto) {
    const f = await fotoYukla(y.kompaniyaId, y.foto, y.fotoOperationId ?? y.id);
    /* Rasm yaroqsiz bo'lsa yozuv yo'qolmasin: hodisa rasmsiz ham yoziladi. */
    if (f.ok) { yuk.foto_r2 = f.r2Kalit; yuk.foto_sha256 = f.sha256; }
    else if (f.code !== 'TUR_NOTOGRI' && f.code !== 'HAJM_NOTOGRI') return rad(f.code);
  }
  const r = await darvozaYoz(y.kompaniyaId, y.obyektId, y.id, yuk);
  return r.ok ? { ok: true } : rad(r.code);
}

/**
 * Faqat shu odamning yozuvlarini yuboradi. Xavf va to'xtatilgan material navbatda birinchi ketadi (boshqa yozuvga bog'liq emas).
 * So'rov serverga umuman yetmagan bo'lsa (NETWORK) urinish sanalmaydi: internet kun bo'yi uzilib tursa ham yozuv «qabul qilinmadi» bo'lib
 * qolmasin — urinishlar chegarasi (lib/qayta-urinish) faqat server javob bergan xatolar uchun.
 */
export function darvozaYubor(o: NavbatOmbor, aktorId: number): Promise<SyncHisobot> {
  let yetmadi = false;
  const xavf = (y: NavbatYozuv) => Number(xavfliTur((y.payload as { tur: YangiYozuv['tur'] }).tur));
  const faqat: NavbatOmbor = {
    ...o,
    hammasi: async () => (await o.hammasi()).filter((y) => ozimniki(y, aktorId)).sort((a, b) => xavf(b) - xavf(a) || a.yaratildi - b.yaratildi),
    yangila: (y) => { const urinish = y.urinish - 1; return o.yangila(yetmadi ? { ...y, xato: null, urinish, ...(urinish <= 0 ? { birinchiXato: undefined } : {}) } : y); },
  };
  return navbatniYubor(faqat, async (y) => { const r = await bittasiniYubor(y); yetmadi = !r.ok && r.xato === 'NETWORK'; return r; }, undefined, `darvoza:${aktorId}`);
}

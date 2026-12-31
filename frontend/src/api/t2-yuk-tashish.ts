/**
 * Yuk tashish (Logistika P1) — gateway mijozi: `/api/yuk-tashish` (haydovchi + yuk egasi kuzatuvi) va `/api/yuk-dalil` (foto/imzo R2 ga).
 * Actor sessiyadan; yakka haydovchi kompaniyasiz ishlaydi. Narx QQS siz; NULL = noma'lum. Server: 20261216400000_t2_logistika_yuk_p1_v1.
 */
import { yangiOperationId } from './supabase';
import { egaKuzatTekshir } from '../lib/yuk-tashish/kuzatuv';
import { yakunTekshir } from '../lib/yuk-tashish/yakun';
import { manzilOlTekshir, navbatOlTekshir, navbatTakliflarTekshir } from '../lib/yuk-tashish/navbat';
import { bahoNazoratTekshir, bahoTekshir } from '../lib/yuk-tashish/baho';
import { takliflarimTekshir, yukEgalariTekshir } from '../lib/yuk-tashish/yuk-topish';

export type YtNatija<T> = { ok: true; natija: T } | { ok: false; code: string };
export type YtQadam = 'bron' | 'keldi' | 'yuklandi' | 'yolda' | 'yetkazdi';
export type MashinaQator = { id: number; davlat_raqami: string; turi: string; yuk_t: number | null; yuk_m3: number | null; holat: string };
export type TashuvchiProfil = {
  id: number; tur: 'yakka' | 'firma'; kompaniya_id: number | null; ism: string; telefon: string | null; daraja: number; reyting_ortacha: number | null; reyting_soni: number;
  onlayn: boolean; joy_lat: number | null; joy_lng: number | null; joy_vaqt: string | null;
};
export type YaqinYuk = {
  id: number; nom: string; yuk_turi: string; a_nom: string | null; b_nom: string | null; a_lat: number | null; a_lng: number | null; masofa_km: number | null; tonna: number | null;
  hajm_m3: number | null; sana_dan: string | null; sana_gacha: string | null; tolov_shakli: string; narx_rejim: 'qat_iy' | 'taklif'; mashina_sinf: string | null;
  narx_taklif_qqs_siz: number | null; qqs_foiz: number; holat: string; joydan_km: number;
};
export type MenikiBron = {
  id: number; yuk_id: number; holat: string; qadam: YtQadam; /** null va pul_korinadi=false: firma tayinlagan haydovchiga narx berilmaydi. */ narx_qqs_siz: number | null; pul_korinadi?: boolean; yuk: string; a_nom: string | null; b_nom: string | null;
  a_lat: number | null; a_lng: number | null; b_lat: number | null; b_lng: number | null; yetkazildi_vaqt: string | null; baholangan: boolean;
  haydovchi_id: number | null; haydovchi: string | null; mening: boolean; buyurtma_id: number | null;
  /** Akkauntsiz haydovchi (kartochka, 20270303130000): qadamlarni dispetcher uning nomidan belgilaydi. */ haydovchi_karta_id?: number | null;
};
export type EgaKuzat = {
  yuk_holat: string; buyurtma_id: number | null; qabul_so_rov: boolean;
  bron: null | { id: number; holat: string; qadam: YtQadam; qabul_kod: string; tashuvchi: string; telefon: string | null; reyting: number | null; reyting_soni: number; qabul_nom: string | null; yetkazildi_vaqt: string | null; haydovchi?: string | null };
  joy: null | { lat: number; lng: number; vaqt: string; soniya_oldin: number; iz: Array<[number, number, number]>; arxivlandi?: boolean; iz_km?: number | null; iz_daqiqa?: number | null };
};

async function chaqir<T>(amal: string, body: Record<string, unknown>, yol = '/api/yuk-tashish'): Promise<YtNatija<T>> {
  try {
    const r = await fetch(yol, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ amal, ...body }) });
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: T & { ok?: boolean; code?: string }; code?: string } | null;
    if (!j?.ok || !j.natija) return { ok: false, code: j?.code ?? 'HTTP_' + r.status };
    if ((j.natija as { ok?: boolean }).ok === false) return { ok: false, code: (j.natija as { code?: string }).code ?? 'XATO' };
    return { ok: true, natija: j.natija };
  } catch { return { ok: false, code: 'NETWORK' }; }
}
const yoz = <T>(amal: string, data: Record<string, unknown>, operationId: string = yangiOperationId(), kompaniyaId?: number) =>
  chaqir<T>(amal, { data, operation_id: operationId, ...(kompaniyaId != null ? { kompaniya_id: kompaniyaId } : {}) });

/** Shu shlyuzning umumiy chaqiruvi — boshqa mijoz fayllari (t2-logistika.ts) ham shu yo'ldan foydalanadi. */
export const ytChaqir = chaqir;

export async function ytProfil() {
  const r = await chaqir<{ tashuvchi: TashuvchiProfil | null; mashinalar: MashinaQator[] }>('profil', {});
  /* «Profil yo'q» — aniq null; maydonning o'zi yo'q bo'lsa javob chala. */
  return r.ok && r.natija.tashuvchi === undefined ? { ok: false as const, code: 'JAVOB_NOTOGRI' } : r;
}
/** Ro'yxat maydoni massiv bo'lmasa — normal xato (qoida 16: javob chegarada tekshiriladi, sahifa yiqilmaydi). */
export function royxatTekshir<K extends string, T>(r: YtNatija<Record<K, T[]>>, maydon: K): YtNatija<Record<K, T[]>> {
  if (!r.ok) return r;
  return Array.isArray((r.natija as Record<string, unknown>)[maydon]) ? r : { ok: false, code: 'JAVOB_NOTOGRI' };
}
export const ytReys = async () => royxatTekshir(await chaqir<{ bronlar: MenikiBron[] }>('reys', {}), 'bronlar');
export const ytYaqin = async (f: { lat?: number; lng?: number; radius_km?: number }) => royxatTekshir(await chaqir<{ yuklar: YaqinYuk[] }>('yaqin', { data: f }), 'yuklar');
export const ytSaqla = (d: { ism: string; telefon?: string; davlat_raqami?: string; turi?: string; yuk_t?: number; kompaniya_id?: number }) => yoz<{ tashuvchi_id: number; daraja: number }>('saqla', d);
export const ytHolat = (onlayn: boolean, joy?: { lat: number; lng: number }) => yoz<{ onlayn: boolean }>('holat', { onlayn, ...(joy ?? {}) });
export const ytQabul = (yukId: number, harakat: 'bron' | 'taklif', narx?: number) => yoz<{ ok: true }>('qabul', { yuk_id: yukId, harakat, ...(narx != null ? { narx_qqs_siz: narx } : {}) });
export const ytQadam = (bronId: number, qadam: Exclude<YtQadam, 'bron'>, ekstra: { qabul_nom?: string; kod?: string; imzo_r2_kalit?: string } = {}) =>
  yoz<{ qadam: YtQadam }>('qadam', { bron_id: bronId, qadam, ...ekstra });
export const ytDalil = (bronId: number, tur: 'yuklash' | 'yetkazish', r2Kalit: string, sha256: string) => yoz<{ dalil_id: number }>('dalil', { bron_id: bronId, tur, r2_kalit: r2Kalit, sha256 });
export const ytBekor = (bronId: number, sabab: string) => yoz<{ ok: true }>('bekor', { bron_id: bronId, sabab });
export const ytBaho = (bronId: number, ball: number, izoh?: string) => yoz<{ ok: true }>('baho', { bron_id: bronId, ball, ...(izoh ? { izoh } : {}) });
export const ytJoy = (bronId: number, lat: number, lng: number, aniqlikM?: number) => chaqir<{ iz_soni?: number }>('joy', { data: { bron_id: bronId, lat, lng, ...(aniqlikM != null ? { aniqlik_m: Math.round(aniqlikM) } : {}) } });
export async function ytEgaKuzat(kompaniyaId: number, yukId: number): Promise<YtNatija<EgaKuzat>> {
  const r = await chaqir<EgaKuzat>('ega_kuzat', { kompaniya_id: kompaniyaId, data: { yuk_id: yukId } });
  if (!r.ok) return r;
  try { return { ok: true, natija: egaKuzatTekshir(r.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
export const ytYukQosh = (kompaniyaId: number, d: { yuk_id: number; narx_rejim?: 'qat_iy' | 'taklif'; mashina_sinf?: string; zayavka_id?: number; buyurtma_id?: number }) =>
  yoz<{ id: number }>('yuk_qosh', d, yangiOperationId(), kompaniyaId);

/** Foto/imzo → R2. Qaytgan kalit/xesh `ytDalil` yoki `ytQadam(imzo_r2_kalit)` ga beriladi. */
export async function ytFaylYukla(blob: Blob): Promise<{ ok: true; r2_kalit: string; sha256: string } | { ok: false; code: string }> {
  try {
    const f = new FormData();
    f.append('fayl', new File([blob], 'dalil', { type: blob.type || 'image/jpeg' }));
    f.append('operation_id', yangiOperationId());
    const r = await fetch('/api/yuk-dalil', { method: 'POST', body: f, credentials: 'same-origin' });
    const j = await r.json().catch(() => null) as { ok?: boolean; r2_kalit?: string; sha256?: string; code?: string } | null;
    if (!j?.ok || !j.r2_kalit || !j.sha256) return { ok: false, code: j?.code ?? 'HTTP_' + r.status };
    return { ok: true, r2_kalit: j.r2_kalit, sha256: j.sha256 };
  } catch { return { ok: false, code: 'NETWORK' }; }
}

export type ParkHaydovchi = { foydalanuvchi_id: number; ism: string; holat: string };
export const ytPark = () => chaqir<{ tashuvchi_id: number; tur: 'yakka' | 'firma'; haydovchilar: ParkHaydovchi[]; mashinalar: MashinaQator[] }>('park', { data: {} });
export const ytHaydovchiQosh = (login: string) => yoz<{ haydovchi_id: number }>('haydovchi_qosh', { login });
export const ytTayinla = (bronId: number, haydovchiId: number, mashinaId?: number) => yoz<{ ok: true }>('tayinla', { bron_id: bronId, haydovchi_id: haydovchiId, ...(mashinaId != null ? { mashina_id: mashinaId } : {}) });
export type BuyurtmaYuk = { buyurtma_id: number; yuk_id: number; holat: string; qabul_so_rov: boolean };
export const ytBuyurtmaYuklar = (kompaniyaId: number, ids: number[]) => chaqir<{ yuklar: BuyurtmaYuk[] }>('buyurtma_yuklar', { kompaniya_id: kompaniyaId, data: { ids } });

// Yuk-taksi 2-bosqich (20270212013300). Server funksiyasi yo'q bo'lsa — SERVER_YANGILANMAGAN, UI imkoniyatni yashiradi.
async function tekshirib<T>(r: YtNatija<unknown>, f: (x: unknown) => T): Promise<YtNatija<T>> {
  if (!r.ok) return r;
  try { return { ok: true, natija: f(r.natija) }; } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
/** Buyurtma/ta'minot so'rovi uchun ma'lum A/B nuqtalar (manbasi bilan). Obyektni server o'zi topadi. */
export const ytManzilOl = async (kompaniyaId: number, d: { buyurtma_id?: number; zayavka_id?: number }) =>
  tekshirib(await chaqir<unknown>('manzil_ol', { kompaniya_id: kompaniyaId, data: d }), manzilOlTekshir);
/** Nuqtani bir marta saqlash: 'obyekt' — buyurtma/so'rov obyekti; 'kompaniya' — o'z yuklash nuqtasi. Bor nuqtani o'zgartirish faqat versiya bilan. */
export const ytManzilSaqla = (kompaniyaId: number, d: { nuqta: 'obyekt' | 'kompaniya'; buyurtma_id?: number; zayavka_id?: number; lat: number; lng: number; nom?: string; manba?: 'xarita' | 'qidiruv' | 'qolda'; versiya?: number }) =>
  yoz<{ id: number; versiya: number }>('manzil_saqla', d, yangiOperationId(), kompaniyaId);
export const ytMengaTaklif = async () => tekshirib(await chaqir<unknown>('menga_taklif', {}), navbatTakliflarTekshir);
export const ytNavbatJavob = (yukId: number, javob: 'qabul' | 'rad', operationId: string = yangiOperationId()) =>
  yoz<{ yuk_id: number; javob: string; bron_id?: number }>('navbat_javob', { yuk_id: yukId, javob }, operationId);
export const ytNavbatOl = async (kompaniyaId: number, yukId: number) =>
  tekshirib(await chaqir<unknown>('navbat_ol', { kompaniya_id: kompaniyaId, data: { yuk_id: yukId } }), navbatOlTekshir);

// Reys yakuni (20270218110000): qadam vaqtlari, fotolar, omborga kirim va obyekt xarajati.
export const ytYakun = async (bronId: number) => tekshirib(await chaqir<unknown>('yakun', { data: { bron_id: bronId } }), yakunTekshir);
export const ytXarajatYoz = (kompaniyaId: number, bronId: number, tasdiqYetkazish = false) =>
  yoz<{ xarajat_id: number }>('xarajat_yoz', { bron_id: bronId, ...(tasdiqYetkazish ? { tasdiq_yetkazish: true } : {}) }, yangiOperationId(), kompaniyaId);

// Haydovchi yuk topishi (20270220110000). Server funksiyasi yo'q bo'lsa — SERVER_YANGILANMAGAN, UI shu qatorni sababi bilan yashiradi.
export const ytYukEgalari = async (yukIds: number[]) => tekshirib(await chaqir<unknown>('yuk_egalari', { data: { yuk_ids: yukIds.slice(0, 100) } }), yukEgalariTekshir);
export const ytTakliflarim = async () => tekshirib(await chaqir<unknown>('takliflarim', {}), takliflarimTekshir);
export const ytTaklifJavob = (taklifId: number, harakat: 'qabul' | 'qaytar', operationId: string = yangiOperationId()) =>
  yoz<{ ok: true }>('taklif_javob', { taklif_id: taklifId, harakat }, operationId);

// Ikki tomonlama baho (20270220110000): tomonni server aniqlaydi. `tahrir` — 1 soat ichida o'z bahosini o'zgartirish.
export const ytBahoOl = async () => tekshirib(await chaqir<unknown>('baho_ol', {}), bahoTekshir);
export const ytBahoBer = (bronId: number, ball: number, sabablar: readonly string[], tahrir = false) =>
  yoz<{ ok: true }>('baho_ber', { bron_id: bronId, ball, sabablar: sabablar.join(','), ...(tahrir ? { tahrir: true } : {}) });

export const ytBahoNazorat = async () => tekshirib(await chaqir<unknown>('baho_nazorat', {}), bahoNazoratTekshir);
export const ytBahoBekor = (bahoId: number, sabab: string) => yoz<{ baho_id: number }>('baho_bekor', { baho_id: bahoId, sabab });

export const YT_XATO: Readonly<Record<string, string>> = {
  YETKAZILMAGAN: 'Reys hali yetkazilmagan.', NARX_YOQ: 'Reys narxi kiritilmagan.', OBYEKT_YOQ: 'Buyurtma obyektga bog‘lanmagan.', YETKAZISH_NARXI_BOR: 'Buyurtmada yetkazish narxi bor.',
  NAVBAT_BOSHQADA: 'Bu yuk hozir boshqa haydovchiga taklif qilingan.', MUDDAT_OTDI: 'Javob vaqti tugadi.', TAKLIF_SIZGA_EMAS: 'Bu taklif sizga emas.', NAVBAT_YOQ: 'Taklif topilmadi.', RAD_ETILGAN: 'Siz bu taklifni rad etgansiz.',
  OBYEKT_SCOPE_MISMATCH: 'Obyekt topilmadi.', BUYURTMA_SCOPE_MISMATCH: 'Buyurtma topilmadi.', ZAYAVKA_SCOPE_MISMATCH: 'So‘rov topilmadi.', OBYEKT_KERAK: 'Obyekt aniqlanmadi.', BOR: 'Nuqta allaqachon saqlangan.', VERSION_CONFLICT: 'Nuqtani boshqa odam o‘zgartirgan. Sahifani yangilang.', KOORDINATA_NOTOGRI: 'Nuqta noto‘g‘ri.',
  NETWORK: 'Tarmoq xatosi. Qayta urining.', JAVOB_NOTOGRI: 'Server javobi kutilgandek emas. Keyinroq urining.', AUTH_REQUIRED: 'Tizimga qayta kiring.', PERMISSION_DENIED: 'Ruxsat yo‘q.', SERVER_YANGILANMAGAN: 'Server hali yangilanmagan.',
  YB_TASHUVCHI_YOQ: 'Avval haydovchi profilini yarating.', YB_FIRMA_BOR: 'Bu firmaning tashuvchi profili hozirgina ochildi. Sahifani yangilang: mashina va reyslarni siz ham boshqarasiz.', YB_PROFIL_REYSLI: 'Profilda reys, mashina, haydovchi yoki taklif bor: uni boshqa turga yoki boshqa firmaga o‘tkazib bo‘lmaydi. Firma profilini boshqa xodim ochsin.', JOY_KERAK: 'Joylashuvni yoqing.', REJIM_TAKLIF: 'Bu yuk uchun narx taklif qilinadi.', REJIM_QATIY: 'Bu yuk qat‘iy narxda.',
  HOLAT: 'Yuk endi band yoki holati o‘zgargan.', QADAM_TARTIB: 'Qadam tartibi buzildi.', DALIL_KERAK: 'Avval foto qo‘shing.', QABUL_NOM_KERAK: 'Qabul qiluvchi nomini kiriting.',
  BRON_TOPILMADI: 'Reys topilmadi.', REYS_FAOL_EMAS: 'Reys faol emas.', DARAJA_YETARLI_EMAS: 'Mashina va sig‘imni kiriting.', MASHINA_KERAK: 'Avval mashina qo‘shing.', KOD_NOTOGRI: 'Kod noto‘g‘ri.', OZ_YUKI: 'O‘z yukingizni qabul qila olmaysiz: yukni boshqa kompaniya yoki boshqa haydovchi qabul qiladi.',
  SIGIM_YETMAYDI: 'Bu yuk mashinangizga sig‘maydi.', NARX_KERAK: 'Narxni kiriting.', QATIY_NARX_YOQ: 'Yuk egasi narx yozmagan.', YUK_TOPILMADI: 'Yuk topilmadi.', TAKLIF_TOPILMADI: 'Taklif endi amalda emas.', ISM_KERAK: 'Ismingizni yozing.', TASHUVCHI_BLOKLANGAN: 'Profilingiz vaqtincha to‘xtatilgan.',
  BALL_NOTOGRI: 'Yulduzni tanlang.', SABAB_KERAK: 'Sababini tanlang.', SABAB_NOTOGRI: 'Sababini ro‘yxatdan tanlang.', BAHO_BERILGAN: 'Bu reysni baholab bo‘lgansiz.', BAHO_QOTGAN: 'Bahoni endi o‘zgartirib bo‘lmaydi.',
  BAHO_MUDDATI: 'Baholash muddati (14 kun) tugagan.', BAHO_AYBDOR: 'Reysni bekor qilgan tomon baho bermaydi.', OZ_BAHO: 'O‘z kompaniyangiz reysini baholab bo‘lmaydi.', BAHO_TOPILMADI: 'Baho topilmadi yoki allaqachon bekor qilingan.',
  FAQAT_FIRMA: 'Haydovchi qo‘shish faqat firma profili uchun.', FIRMA_AZOSI_EMAS: 'Bu foydalanuvchi firma a‘zosi emas. Avval uni kompaniyaga a‘zo qiling.', FOYDALANUVCHI_TOPILMADI: 'Bunday loginli foydalanuvchi topilmadi. Login to‘g‘ri yozilganini tekshiring.', HAYDOVCHI_FIRMANIKI_EMAS: 'Bu haydovchi firmangizda emas.',
  LOGIN_KERAK: 'Haydovchi loginini yozing.', HAYDOVCHI_AKKAUNTLI: 'Bu haydovchining akkaunti bor: reysni telefonidan o‘zi yuritadi.', KARTA_BIRIKTIRILMAGAN: 'Avval reysga haydovchi biriktiring.', SANA_NOTOGRI: 'Sana noto‘g‘ri. Yilni to‘liq yozing.', MASHINA_FIRMANIKI_EMAS: 'Bu mashina firmangizda emas.',
};

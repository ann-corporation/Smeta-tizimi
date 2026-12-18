/**
 * Platforma boshqaruv paneli API (egasi, 2026-10-02). Shlyuz: /api/boshqaruv (GET — o'qish, POST — o'zgartirish).
 * Superadmin tekshiruvi bazada; bu yerda faqat tiplar va chaqiruv.
 */
export type BUmumiy = {
  foydalanuvchi: { jami: number; faol: number; google: number; yangi_7: number; yangi_30: number };
  kompaniya: { jami: number; yangi_30: number };
  obyekt: number; smeta_qator_taxmin: number;
  token: { berilgan: number; sotilgan: number; sarflangan: number; sarf_30: number; qoldiq: number };
  token_amal: { amal: string; token: number; soni: number }[];
  royxat_oxirgi: { id: number; vaqt: string; login: string; ism: string | null; kompaniya: string | null; google: boolean }[];
  demo_obyekt: { id: number | null; nom: string | null } | null;
};
export type BAzolik = { azolik_id: number; kompaniya_id: number; kompaniya: string; rol: string };
export type BFoydalanuvchi = {
  id: number; login: string; ism: string | null; email: string | null; holat: 'faol' | 'bekor'; yaratildi: string;
  google: boolean; parol: boolean; ozi_royxat: boolean; azoliklar: BAzolik[];
};
export type BKompaniya = {
  id: number; nom: string; kod: string; faol: boolean; inn: string | null; telefon: string | null; yaratildi: string;
  boss: string | null; azolar: number; obyektlar: number;
  balans: number; sarf_30: number;
};
export type BStirKompaniya = {
  id: number; nom: string; kod: string; inn: string | null; stir_holat: 'tasdiqlanmagan' | 'kutilmoqda' | 'tasdiqlangan' | 'rad';
  stir_sabab: string | null; stir_vaqt: string | null; stir_usul: 'qolda' | 'avto' | 'meros' | null; tekshirgan: string | null; boss: string | null; inn_takror: number; yaratildi: string;
};
export type BTokenDaftar = {
  harakatlar: { id: number; vaqt: string; kompaniya_id: number; kompaniya: string; tur: string; amal: string | null; miqdor: number; birlik_soni: number | null; izoh: string | null; kim: string | null }[];
  oylar: { oy: string; berilgan: number; sotilgan: number; sarflangan: number }[];
};
export type BTolov = { id: number; vaqt: string; kompaniya_id: number; kompaniya: string; kim: string | null; paket: string | null; token: number; summa_som: number; usul: string; tolov_malumot: string | null; holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad' | 'bekor'; sabab: string | null; hal_qilindi: string | null };
/** Billing saga: natijasi 30 daqiqadan beri noma'lum sarf (mijoz yakunlamadi ham, qaytarmadi ham). */
export type BSagaKutilmoqda = { sarf_operation_id: string; kompaniya_id: number; kompaniya: string; kim: string | null; amal: string | null; token: number; yaratildi: string; hujjat: string | null; obyekt: string | null };
export type BAudit ={ id: number; vaqt: string; kompaniya_id: number; kompaniya: string | null; obyekt_id: number | null; kim: string | null; amal: string; modul: string; tafsilot: string | null; oldin?: Record<string, unknown> | null; keyin?: Record<string, unknown> | null };

/** Qo'lda kiritilgan platforma xarajati (Platforma #902). summa=null — noma'lum. jami[valyuta].summa=null — shu valyutada noma'lum qator bor. */
export type BXarajatQator = { id: number; oy: string; manba: string; nom: string; summa: number | null; valyuta: 'USD' | 'UZS'; izoh: string | null; yaratildi: string; yangilandi: string | null };
export type BXarajat = { qatorlar: BXarajatQator[]; jami?: Partial<Record<'USD' | 'UZS', { summa: number | null; nomalum_soni: number }>> };

/** Platforma #907: kompaniya disk sarfi (bayt). Shaxsiy (kompaniyasiz) fayllar kirmaydi. */
export type BDisk = { jami: { kompaniya_soni: number; bayt: number; ortiqcha_bayt: number }; qatorlar: { kompaniya_id: number; nom: string; bayt: number; limit_bayt: number | null; ortiqcha_bayt: number; foydalanuvchi: number }[] };
/** Yangi foydalanuvchilar manbasi (first-touch): kanal x kampaniya x kun + so'nggi ro'yxatlar (manbasiz = 'nomalum'). */
export type BManbaKanal = 'google_ads' | 'facebook' | 'instagram' | 'telegram' | 'organic_search' | 'direct' | 'referral' | 'ilova' | 'boshqa' | 'nomalum';
export type BManbaOxirgi = { foydalanuvchi_id: number; login: string | null; ism: string | null; vaqt: string; kanal: BManbaKanal; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; referrer: string | null; landing: string | null; klik_turi: string | null; platforma: string | null; ref_kod: string | null; obyekt_soni: number; token_sarf: number; oxirgi_faollik: string | null };
export type BManba = { kun: number; jami: number; kanal: { kanal: BManbaKanal; soni: number }[]; jadval: { kun: string; kanal: BManbaKanal; utm_campaign: string | null; soni: number }[]; oxirgi: BManbaOxirgi[] };
/** Hujjat daromadi: token daftaridagi sof sarf (qaytarishlar ayirilgan) — oy, kompaniya, amal kesimi. */
export type BHujjatDaromadQator = { oy: string; kompaniya_id: number; kompaniya: string; amal: string | null; soni: number; token: number; qaytarilgan_soni?: number; birlik: number | null };
export type BHujjatDaromad = { qatorlar: BHujjatDaromadQator[]; token_som: number | null };

/** Obuna pulti (superadmin): rejalar (to'liq qator, limitlar bilan), so'rovlar, faol obunalar. Bo'sh qiymat = null (noma'lum), 0 emas. */
export type BObunaReja = {
  kod: string; nom: string; daraja: 'shaxsiy' | 'kompaniya'; tavsif: string | null;
  oylik_som: number | null; yillik_som: number | null; narx_belgilandi: boolean | null;
  oylik_usd?: number | null; yillik_usd?: number | null; limit_asos_usd?: number | null;
  limit_5soat: number | null; limit_hafta: number | null; imkoniyatlar: string[]; tartib: number | null; faol: boolean;
};
export type BObunaSorov = {
  id: number; foydalanuvchi_id: number | null; login: string | null; kompaniya_id: number | null; kompaniya: string | null;
  reja_kod: string; davr: 'oylik' | 'yillik'; orinlar: number | null; holat: 'kutilmoqda' | 'tasdiqlandi' | 'rad' | 'bekor'; sabab: string | null;
  yaratildi: string; hal_qilindi: string | null;
};
export type BObunaBerilgan = {
  id: number; reja_kod: string; daraja: 'shaxsiy' | 'kompaniya'; kompaniya_id: number | null; kompaniya: string | null;
  foydalanuvchi_id: number | null; login: string | null; davr: 'oylik' | 'yillik'; orinlar: number | null; band_orinlar: number | null;
  boshlandi: string; tugaydi: string; ortiqcha_ruxsat: boolean;
};
/** Faol obunalar ro'yxati javobda 'obunalar' kaliti ostida keladi: indeks bilan o'qiladi (`natija['obunalar']`). */
export type BObuna = { rejalar: BObunaReja[]; sorovlar: BObunaSorov[] } & { readonly [kalit: string]: unknown };
/** Obuna USD pulti: sozlama (k, kesh), kompaniya yuk narxlari, samarali limitlar (token raqamlari FAQAT superadmin pultida). */
export type BObunaYukNarx = { reja_kod: string; ulchov: 'azo' | 'obyekt' | 'disk_mb' | 'sarf'; kvota: number; qadam: number; qadam_usd: number };
export type BObunaUsd = {
  sozlama: { k: number; hafta_oy: number; yuk_kesh_soat: number; usd_kurs: number; token_som: number; qqs_foiz: number | null };
  yuk_narx: BObunaYukNarx[]; limitlar: { kod: string; limit_5soat: number | null; limit_hafta: number | null }[];
};
export const obunalarOl = (n: BObuna): BObunaBerilgan[] => (Array.isArray(n['obunalar']) ? n['obunalar'] as BObunaBerilgan[] : []);

type Javob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };

export async function boshqaruvOqi<T>(bolim: 'umumiy' | 'foydalanuvchilar' | 'kompaniyalar' | 'token' | 'audit' | 'tolovlar' | 'token_saga' | 'tizim_ruxsat' | 'xarajat' | 'disk' | 'hujjat_daromad' | 'manba' | 'stir_navbat' | 'kamchilik' | 'kamchilik_paket' | 'kamchilik_sozlama' | 'sinov_shubhali' | 'schetlar' | 'rekvizit' | 'rozilik' | 'obuna' | 'obuna_usd', p: Record<string, string | number | null | undefined> = {}): Promise<Javob<T>> {
  const q = new URLSearchParams({ bolim });
  for (const [k, v] of Object.entries(p)) if (v != null && v !== '') q.set(k, String(v));
  try {
    const r = await fetch('/api/boshqaruv?' + q.toString());
    const j = await r.json();
    return j.ok ? { ok: true, natija: j.natija as T } : { ok: false, error: j.error || j.code || 'Xato', code: j.code };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

export async function boshqaruvYoz(amal: 'foydalanuvchi_holat' | 'azolik' | 'narx' | 'sozlama' | 'tolov_hal' | 'token_saga_hal' | 'xarajat_saqla' | 'stir_qaror' | 'kamchilik_holat' | 'kamchilik_sozlama_saqla' | 'sinov_amal' | 'sinov_sozlama_saqla' | 'schet_holat' | 'rekvizit_saqla' | 'obuna_reja_saqla' | 'obuna_sorov_hal' | 'obuna_ber' | 'obuna_bekor' | 'obuna_tarif_saqla' | 'obuna_narx_saqla' | 'obuna_yuk_saqla' | 'obuna_sozlama_saqla', so: Record<string, unknown>): Promise<{ ok: boolean; xabar: string }> {
  try {
    const r = await fetch('/api/boshqaruv', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, ...so }) });
    const j = await r.json();
    if (j.ok && (j.natija?.ok ?? true)) return { ok: true, xabar: 'Saqlandi' };
    return { ok: false, xabar: XATO[j.code] || XATO[j.natija?.code] || j.error || j.code || 'Bajarilmadi' };
  } catch { return { ok: false, xabar: 'Tarmoq xatosi' }; }
}

const XATO: Record<string, string> = {
  SUPERADMIN_KERAK: 'Bu amal faqat platforma superadmini uchun.',
  IZOH_MAJBURIY: 'Sababni yozing (audit uchun majburiy).',
  OZINI_BLOKLASH_MUMKIN_EMAS: 'O‘zingizni bloklay olmaysiz.',
  OZINI_PASAYTIRISH_MUMKIN_EMAS: 'O‘zingizning superadmin huquqingizni olib tashlay olmaysiz.',
  OXIRGI_SUPERADMIN: 'Bu oxirgi superadmin — olib tashlab bo‘lmaydi.',
  ROL_NOTOGRI: 'Rol noto‘g‘ri.', TOPILMADI: 'Topilmadi.', QIYMAT_NOTOGRI: 'Qiymat noto‘g‘ri.',
  ALLAQACHON_HAL_QILINGAN: 'Bu so‘rov allaqachon hal qilingan.', QAROR_NOTOGRI: 'Qaror noto‘g‘ri.',
  SABAB_KERAK: 'Sababni yozing (kamida 3 belgi).',
  BALANS_MINUS: 'Bonus allaqachon sarflangan — bekor qilib bo‘lmaydi (faqat ko‘rik uchun qoladi).', ALLAQACHON_BEKOR: 'Bu bonus allaqachon bekor qilingan.',
  BONUS_YOQ: 'Bu akkauntda sinov bonusi yo‘q.', HOLAT_NOTOGRI: 'Bu holatda bu amal mumkin emas.', BERILMADI: 'Bonus berilmadi (ish joyi yo‘q yoki bonus sozlamasi 0).', SARF_TOPILMADI: 'Sarf topilmadi.',
  OPERATION_REQUIRED: 'Amal identifikatori yo‘q — sahifani yangilang.', MAYDON_KERAK: 'Oy, manba va nomni kiriting.', SUMMA_NOTOGRI: 'Summa manfiy bo‘lmasligi kerak (bo‘sh — noma’lum).',
  STIR_YOQ: 'Kompaniyada STIR (9 raqam) kiritilmagan — avval egasi kiritsin.', INN_BAND: 'Bu STIR boshqa kompaniyada allaqachon tasdiqlangan.', COMPANY_NOT_FOUND: 'Kompaniya topilmadi.',
  BEPUL_TARIF_KERAK:'Bepul tarifni o‘chirib bo‘lmaydi — ro‘yxatdan o‘tganlar shu tarifni oladi.',
};

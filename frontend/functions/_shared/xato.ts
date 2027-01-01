/**
 * xato.ts — server javoblarida XAVFSIZ xato. Xom PostgREST/Supabase/HTML
 * tafsiloti brauzerga HECH QACHON chiqmaydi (schema/implementation oshkorligi).
 * Xom matn `console.error` ga (Cloudflare telemetriyasi) yoziladi, foydalanuvchi
 * barqaror `code` + o'zbekcha xabar oladi.
 */
const XABAR: Record<string, string> = {
  AUTH_REQUIRED: 'Sessiya muddati tugagan. Chiqib, qaytadan kiring.',
  CONFIG: 'Server sozlanmagan. Administrator bilan bog‘laning.',
  FORBIDDEN: 'Bu amal uchun ruxsatingiz yo‘q.',
  NOT_FOUND: 'So‘ralgan ma’lumot topilmadi.',
  BAD_REQUEST: 'So‘rov noto‘g‘ri.',
  CONFLICT: 'Ma’lumot boshqa joyda o‘zgargan — sahifani yangilang.',
  STALE_VERSION: 'Ma’lumot boshqa joyda o‘zgargan — sahifani yangilang.',
  FAKT_CONFLICT: 'Fakt boshqa joyda o‘zgargan — holatni yangilang.',
  REPLICA_CONFLICT: 'Nusxa va kanonik ma’lumot o‘rtasida ziddiyat bor — tekshirish kerak.',
  SHEETS_CONFLICT: 'Sheets nusxasi va kanonik ma’lumot o‘rtasida ziddiyat bor — tekshirish kerak.',
  UPSTREAM: 'Ma’lumotni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.',
  /* F2 yozish (audit 2026-11-06, A-8): baza CHECK/trigger xatolari umumiy «yuklab bo‘lmadi» emas, sababi bilan. */
  F2_HAJM_NOL: 'F2 qatorida hajm 0 — bunday qator yozilmaydi. Hajmi 0 qatorni olib tashlang yoki hajm kiriting.',
  F2_QABUL_QILINGAN: 'Bu qator summasi qotirilgan F-2 da bor, shuning uchun o‘zgarmaydi: aks holda F-2 summasi o‘zgarib ketadi. Tuzatish uchun storno yoki korrektirovka F-2 tuzing.',
  STORNO_ORTIQCHA: 'Bu F-2 qatori allaqachon qaytarilgan: stornolar birga asl F-2 dan oshib ketadi. Oldingi stornoni ko‘ring.',
  STORNO_MANBA_NOTOGRI: 'Storno faqat shu obyektning tasdiqlangan oddiy F-2 sidan qilinadi. Stornoning o‘zi qaytarilmaydi, kerak bo‘lsa uni bekor qiling.',
  F2_SUMMA_ANIQLANMAGAN: 'Asl F-2 ning summasi hali aniqlanmagan: hisoblangani reestrdagi raqamdan farq qiladi. Avval to‘g‘ri summani tasdiqlang, keyin storno qiling.',
  F2_REESTRGA_MOS_EMAS: 'Tasdiqlangan F-2 summasi faqat reestrda qo‘lda yozilgan imzolangan summaga teng bo‘lsa fayldan tiklanadi. Avval reestrdagi raqamni tekshiring.',
  QATOR_ALMASHTIRILGAN: 'Qator yangi smeta versiyasi bilan almashtirilgan — F2 faqat faol qatorlarga yoziladi. Sahifani yangilang.',
  /* Zayavka (t2_procurement_request_*) va umumiy baza xatolari — «yuklab bo‘lmadi» emas, sababi bilan (AUDIT 121). */
  ZAYAVKA_KIM_YOQ: 'Sessiyada foydalanuvchi nomi yo‘q — zayavka kim nomidan yozilishi noma’lum. Chiqib, qaytadan kiring.',
  ZAYAVKA_OBYEKT: 'Obyekt tanlanmagan yoki bu kompaniyaga tegishli emas.',
  ZAYAVKA_MIQDOR: 'Material nomi va miqdor (0 dan katta) kiritilishi shart.',
  ZAYAVKA_MUHIMLIK: 'Muhimlik qiymati noto‘g‘ri. «Past», «O‘rta», «Yuqori» dan birini tanlang.',
  ZAYAVKA_OPERATION: 'Bu amal identifikatori boshqa amal uchun ishlatilgan. Sahifani yangilab, qayta urinib ko‘ring.',
  OZ_SOROVI: 'Bu so‘rovni o‘zingiz yuborgansiz: uni boshqa odam tasdiqlaydi.',
  ZAYAVKA_KIM_NOMALUM: 'So‘rovni kim yuborgani aniqlanmadi. Uni bekor qilib, qaytadan yuboring.',
  QAYTARISH_QATORI: 'Bu qator yetkazuvchiga qaytarish dalolatnomasidan yozilgan: uni alohida o‘zgartirib yoki o‘chirib bo‘lmaydi.',
  STIR_TASDIQ_KERAK: 'Bu amal faqat STIR i tasdiqlangan kompaniyalar uchun. Kompaniya profilida STIR ni kiriting — administrator tekshiradi va «tasdiqlangan» belgisi beriladi.',
  BAZA_MAJBURIY: 'Majburiy maydon to‘ldirilmagan.',
  BAZA_BOGLIQ: 'Bog‘langan yozuv (obyekt, shartnoma yoki kompaniya) topilmadi.',
  BAZA_QIYMAT: 'Kiritilgan son yoki sana noto‘g‘ri. Maydonlarni tekshiring.',
  BAZA_QOIDA: 'Kiritilgan ma’lumot tizim qoidasiga mos kelmadi. Maydonlarni tekshiring.',
  BAZA_SOZLAMA: 'Bu oynani hozir ochib bo‘lmadi — tizimda nosozlik. Birozdan so‘ng qayta urinib ko‘ring; takrorlansa administratorga BAZA_SOZLAMA kodini ayting.',
};

/** Baza (SQLSTATE) va PostgREST (PGRST…) kodlaridan sababli xavfsiz kod. Xom matn brauzerga chiqmaydi. */
function bazaKodiXavfsiz(candidate: string): string | null {
  if (candidate === '23502') return 'BAZA_MAJBURIY';
  if (candidate === '23503') return 'BAZA_BOGLIQ';
  if (candidate === '22P02' || candidate === '22007' || candidate === '22008' || candidate === '22003' || candidate === '22001') return 'BAZA_QIYMAT';
  if (candidate === '23514' || candidate === 'P0001' || candidate === '22023') return 'BAZA_QOIDA';
  if (candidate === '42703' || candidate === '42883' || candidate === '42P01' || candidate === '42725' || candidate === 'PGRST202' || candidate === 'PGRST203') return 'BAZA_SOZLAMA';
  return null;
}

/**
 * Baza xatosidan F2 biznes kodi (faqat xabar/kod bo‘yicha; xom matn brauzerga chiqmaydi):
 *  - 23514 + t2_akt_qator_hajm_check → F2_HAJM_NOL;
 *  - P0001 «QATOR_ALMASHTIRILGAN: …» (versiya qo‘riqchisi triggeri) → QATOR_ALMASHTIRILGAN.
 */
export type BazaBiznesKodi = 'F2_HAJM_NOL' | 'F2_QABUL_QILINGAN' | 'STORNO_ORTIQCHA' | 'STORNO_MANBA_NOTOGRI' | 'F2_SUMMA_ANIQLANMAGAN' | 'F2_REESTRGA_MOS_EMAS' | 'QATOR_ALMASHTIRILGAN' | 'ZAYAVKA_KIM_YOQ' | 'ZAYAVKA_OBYEKT' | 'ZAYAVKA_MIQDOR' | 'ZAYAVKA_MUHIMLIK' | 'ZAYAVKA_OPERATION' | 'STIR_TASDIQ_KERAK' | 'OZ_SOROVI' | 'ZAYAVKA_KIM_NOMALUM' | 'QAYTARISH_QATORI';
export function bazaBiznesKodi(matn: string): BazaBiznesKodi | null {
  try {
    const j = JSON.parse(matn) as { code?: unknown; message?: unknown };
    const m = typeof j.message === 'string' ? j.message : '';
    if (j.code === '23514' && /\bt2_akt_qator_hajm_check\b/.test(m)) return 'F2_HAJM_NOL';
    if (j.code === 'P0001' && /^QATOR_ALMASHTIRILGAN\b/.test(m)) return 'QATOR_ALMASHTIRILGAN';
    /* t2_procurement_request_* RAISE EXCEPTION matnlari (20260829051300) */
    if (j.code === 'P0001') {
      if (/^F2_QABUL_QILINGAN\b/.test(m)) return 'F2_QABUL_QILINGAN';
      if (/^STORNO_ORTIQCHA\b/.test(m)) return 'STORNO_ORTIQCHA';
      if (/^STORNO_MANBA_NOTOGRI\b/.test(m)) return 'STORNO_MANBA_NOTOGRI';
      if (/^F2_SUMMA_ANIQLANMAGAN\b/.test(m)) return 'F2_SUMMA_ANIQLANMAGAN';
      if (/^F2_REESTRGA_MOS_EMAS\b/.test(m)) return 'F2_REESTRGA_MOS_EMAS';
      if (/^STIR_TASDIQ_KERAK\b/.test(m)) return 'STIR_TASDIQ_KERAK';
      if (/^OZ_SOROVI\b/.test(m)) return 'OZ_SOROVI'; // 20270303133000
      if (/^ZAYAVKA_KIM_NOMALUM\b/.test(m)) return 'ZAYAVKA_KIM_NOMALUM'; // 20270303133000
      if (/^QAYTARISH_QATORI\b/.test(m)) return 'QAYTARISH_QATORI'; // 20270303132000
      if (/^requested_by is required/.test(m)) return 'ZAYAVKA_KIM_YOQ';
      if (/^kompaniya_id and obyekt_id are required/.test(m)) return 'ZAYAVKA_OBYEKT';
      if (/^item_text and requested_qty/.test(m)) return 'ZAYAVKA_MIQDOR';
      if (/^invalid priority/.test(m)) return 'ZAYAVKA_MUHIMLIK';
      if (/^operation_id was already used/.test(m)) return 'ZAYAVKA_OPERATION';
    }
    if (j.code === '42501' && /^obyekt_id \d+ does not belong to kompaniya_id/.test(m)) return 'ZAYAVKA_OBYEKT';
  } catch { /* JSON emas */ }
  return null;
}

/** Biznes kodining foydalanuvchiga ko‘rsatiladigan matni (yagona manba: XABAR).
 * F2_QABUL_QILINGAN va STORNO_ORTIQCHA da qaysi qator to‘xtatgani ham aytiladi (ommaviy amal bitta qator sabab bekor bo‘lganda topish uchun): matnni bizning trigger yozadi, qator so‘ralgan obyektniki. */
export const bazaBiznesXabari = (kod: BazaBiznesKodi, matn?: string): string => {
  const asos = XABAR[kod] ?? XABAR.UPSTREAM;
  if ((kod !== 'F2_QABUL_QILINGAN' && kod !== 'STORNO_ORTIQCHA') || !matn) return asos;
  let m: unknown; try { m = (JSON.parse(matn) as { message?: unknown }).message; } catch { return asos; }
  const q = typeof m === 'string' ? /^(?:F2_QABUL_QILINGAN|STORNO_ORTIQCHA): (.{1,200})$/s.exec(m)?.[1] : undefined;
  return q ? `${asos} Qator: ${q}.` : asos;
};

/** Upstream payloaddan foydalanuvchiga chiqishi mumkin bo‘lgan barqaror kodlar.
 * PostgREST/SQL/HTTP ichki kodlari hech qachon tashqariga ko‘chirilmaydi. */
function xavfsizKod(raw: unknown, status: number): string {
  let candidate = '';
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'code' in parsed) {
        const value = (parsed as { code?: unknown }).code;
        if (typeof value === 'string') candidate = value;
      }
    } catch { /* JSON emas — faqat statusga tayanamiz. */ }
  } else if (raw && typeof raw === 'object' && 'code' in raw) {
    const value = (raw as { code?: unknown }).code;
    if (typeof value === 'string') candidate = value;
  }

  if (candidate === '42501' || status === 403) return 'FORBIDDEN';
  /* PT409 — bazaning versiya ziddiyati (20270301230000): 40001 emas, PostgREST qayta bajarmaydi. */
  if (candidate === 'PT409') return 'CONFLICT';
  if (status === 401) return 'AUTH_REQUIRED';
  const baza = bazaKodiXavfsiz(candidate);
  if (baza) return baza;

  /* Ichki SQL/PostgREST nomlarini emas, formati tekshirilgan application
     code'ni qoldiramiz. Shu sabab STALE_VERSION kabi client contractlar
     saqlanadi, lekin PGRST125/SQLSTATE brauzerga chiqmaydi. */
  if (/^[A-Z][A-Z0-9_]{1,63}$/.test(candidate)
      && !/^(PGRST|SQL|HTTP|POSTGRES|PG)[A-Z0-9_]*$/.test(candidate)) {
    return candidate;
  }
  if (status === 404) return 'NOT_FOUND';
  if (candidate === '40001' || candidate === '23505' || status === 409) return 'CONFLICT';
  return 'UPSTREAM';
}

/** Xom javobni log qiladi, foydalanuvchiga xavfsiz `Response` qaytaradi. */
export function xavfsizXato(code: string, status: number, xom?: unknown): Response {
  if (xom != null) {
    try { console.error('[api xato]', code, status, typeof xom === 'string' ? xom.slice(0, 500) : xom); }
    catch { /* ignore */ }
  }
  const xabar = (code === 'F2_QABUL_QILINGAN' || code === 'STORNO_ORTIQCHA') && typeof xom === 'string' ? bazaBiznesXabari(code, xom) : XABAR[code] || XABAR.UPSTREAM;
  /* `error` eski frontend kontraktlari uchun saqlanadi, lekin qiymati
     har doim whitelistdagi xavfsiz xabar bo‘ladi. */
  return Response.json({ ok: false, code, xato: xabar, error: xabar }, { status });
}

/** Supabase/uchinchi tomon javobini xom tafsilotsiz qaytaradi.
 * `javobStatusi` kerak bo'lsa gateway o'zining xavfsiz HTTP semantikasini
 * (masalan, not-applied=501 yoki permission=403) saqlab qoladi; body'dagi
 * upstream matni hech qachon response'ga ko'chmaydi. */
export function xavfsizUpstream(status: number, xom?: unknown, javobStatusi?: number): Response {
  const responseStatus = javobStatusi ?? (status >= 400 && status < 500 ? status : 502);
  return xavfsizXato(xavfsizKod(xom, status), responseStatus, xom);
}

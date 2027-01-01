/**
 * QARSHI TOMON YOZUVI (/api/tomon, /api/laboratoriya): ANIQ RO'YXAT.
 *
 * Darvozaning umumiy qoidasi: so'rovdagi obyekt, qator yoki akt egasi bo'lgan kompaniyada ham ruxsat bo'lsin. Buyurtmachi, texnik nazorat, subpudratchi va laboratoriya
 * esa PUDRATCHINING obyekti bilan ishlaydi, shuning uchun ularga doim 403 chiqardi. Quyidagi amallarda (va faqat ko'rsatilgan kalitda) yozuv egasi so'ralmaydi: ruxsat
 * chaqiruvchining bitta, aniq `kompaniya_id` sida tekshiriladi, obyekt va aloqani esa RPC ning o'zi tekshiradi. Ro'yxatda yo'q amal, kalit yoki yangi eshik — umumiy qoidada.
 *
 * Qo'shish sharti: RPC begona obyektni o'zi rad etadi VA supabase/tests/rollar/begona-tomon.mjs shu amalni ikki xil begona bilan (aloqasiz; o'z faol aloqasi bor, obyekt boshqaniki)
 * haqiqiy yozuv ustida bosadi. O'sha sinov ro'yxatni shu fayldan o'qiydi: sinalmagan amal qo'shilsa yiqiladi.
 *
 * HOLAT: o'qishlar ochiq, YOZISHLAR sukut bo'yicha YOPIQ. Yagona kalit: frontend/wrangler.toml [vars] HAMKOR_YOZISH. Faqat "1" ochadi; "0", bo'sh yoki boshqa qiymatda hamma yozuv
 * umumiy qoidada qoladi (hamkorga 403, avvalgidek). Ochish — egasining qarori. Ikkala holat: supabase/tests/rollar/hamkor-kalit.mjs.
 */
type Royxat = Readonly<Record<string, readonly string[]>>;

/** POST: amal → egasi so'ralmaydigan kalitlar. O'z obyektida qilinadigan amallar (sub_topshir, ulash, texnika_ijara_yarat, sorov_yarat) ataylab yo'q.
 *  vakolat_ber ham yo'q: RPC beruvchi haqiqatan buyurtmachi ekanini tekshirmaydi (bank yoki subpudratchi begona firmani nazoratchi qila oladi). Tuzatilgach qo'shiladi. */
export const TOMON_YOZISH: Readonly<Record<string, Royxat>> = {
  tomon: {
    murojaat_yarat: ['obyekt_id', 'qator_id'], // aloqa faol + obyekt shu aloqa tomoniniki + «obyekt_holat» granti
    tolov_xabar: ['obyekt_id'],                // to'lovchi obyekt egasi bilan faol aloqada
    tekshiruv_yoz: ['obyekt_id'],              // aloqa faol + obyekt aloqa egasiniki + nazorat roli (20270303150000)
    imzochi_saqla: ['obyekt_id'],              // «obyekt_holat» granti; faqat o'z tomonining imzochisi
    tayinlash: ['obyekt_id'],                  // «obyekt_holat» granti; faqat o'z xodimi
    sub_akt_yoz: ['obyekt_id', 'akt_id'],      // «sub_ish» granti; akt_id — t2_sub_akt raqami (t2_akt emas)
    sub_kun_qaror: ['qator_id'],               // qator_id — t2_sub_akt_qator raqami (t2_qator emas)
    texnika_akt_amal: ['akt_id'],              // akt_id — t2_texnika_ijara_akt raqami (t2_akt emas)
  },
  laboratoriya: {
    protokol_yukla: ['obyekt_id', 'qator_id'], // «lab_protokol» granti
    namuna_yoz: ['obyekt_id'],                 // «lab_protokol» granti yoki shu obyektdan kelgan so'rov (20270303150000)
  },
};

/** GET: bo'lim → egasi so'ralmaydigan kalitlar. RPC faqat ochilgan obyektni yoki shu kompaniyaning o'z yozuvlarini qaytaradi. */
export const TOMON_OQISH: Readonly<Record<string, Royxat>> = {
  tomon: {
    obyektlar: ['obyekt_id'], hajm: ['obyekt_id'], sverka: ['obyekt_id'], nazorat_qabul: ['obyekt_id'], imzochilar: ['obyekt_id'], izohlar: ['akt_id'],
    tekshiruvlar: ['obyekt_id'], nazorat_aosr_stol: ['obyekt_id'], eslatmalar: ['obyekt_id', 'qator_id'], sub_oy_xulosa: ['obyekt_id'],
  },
  laboratoriya: { royxat: ['obyekt_id'], natija_royxat: ['obyekt_id'], stol: ['obyekt_id'] },
};

const YOQ: ReadonlySet<string> = new Set();
const sonmi = (v: unknown) => /^[1-9]\d{0,15}$/.test(String(v ?? '')) && Number.isSafeInteger(Number(v));
const ol = (r: Readonly<Record<string, Royxat>>, api: string, amal: unknown): ReadonlySet<string> => {
  if (typeof amal !== 'string' || !Object.hasOwn(r, api) || !Object.hasOwn(r[api], amal)) return YOQ;
  return new Set(r[api][amal]);
};

/** Shu so'rovda egasi so'ralmaydigan kalitlar; bo'sh to'plam — umumiy qoida. Kompaniyasiz yoki ikki xil kompaniyali so'rov doim umumiy qoidada. `yozish` — env.HAMKOR_YOZISH. */
export function qarshiTomonKalitlari(api: string, method: string, b: Record<string, unknown>, q: URLSearchParams, yozish?: string): ReadonlySet<string> {
  if (method === 'GET') {
    const k = q.getAll('kompaniya_id'), bolim = q.getAll('bolim');
    return k.length === 1 && sonmi(k[0]) && bolim.length === 1 ? ol(TOMON_OQISH, api, bolim[0]) : YOQ;
  }
  return yozish === '1' && method === 'POST' && sonmi(b.kompaniya_id) && !q.has('kompaniya_id') ? ol(TOMON_YOZISH, api, b.amal) : YOQ;
}

/**
 * Laboratoriya ekrani hamkor obyektini alohida kalitda yuboradi (`hamkor_obyekt_id`, `hamkor_qator_id`): umumiy egalik tekshiruvi ularni ko'rmaydi, shuning uchun o'sha yozuv ham
 * SHU KALITGA bo'ysunadi — «1» bo'lmasa yopiq. Istisno: `namuna_ol` + `sorov_id` — pudratchining o'z so'roviga javob, obyektni so'rovning o'zi beradi (yuborilgani hisobga olinmaydi).
 */
export function hamkorYozuviYopiq(api: string, method: string, b: Record<string, unknown>, yozish?: string): boolean {
  if (yozish === '1' || api !== 'laboratoriya' || method !== 'POST') return false;
  if (b.amal === 'protokol_yukla') return true; // faqat hamkorga yozadi: obyektni `asl_sorov_id` ham beradi, yuborilgan `obyekt_id` ga ishonib bo'lmaydi
  if (b.amal === 'namuna_ol' && sonmi(b.sorov_id)) return false;
  return Object.keys(b).some((k) => k.startsWith('hamkor_') && b[k] != null && b[k] !== '');
}

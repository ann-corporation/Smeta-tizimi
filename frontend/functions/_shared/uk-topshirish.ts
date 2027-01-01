/**
 * uk-topshirish.ts — bank kafolati / sug'urta polisi, UK (boshqaruv kompaniyasi) ga topshirish va nuqson ro'yxati: SOF so'rov quruvchilari.
 * Oddiy shartnoma bo'yicha kafolat davri nuqsoni ham shu yerda (20270305100000, o'sha t2_bitim_nuqson jadvali).
 * Migratsiya: 20270212004985_t2_bitim_kafolat_topshirish_v1. Ishlatadi: /api/bitim (hisobli, SCOPED), /api/bitim-eshik (taklif havolasi mehmoni).
 * Yangi API fayli YO'Q: mavjud bitim shlyuzlari qat'iy amal ro'yxati bilan kengaytirildi (ixtiyoriy RPC nomi qabul qilinmaydi).
 * Ruxsat shlyuzda emas — RPC birinchi qatorlarida (kafolat: financial.write; topshirish/nuqson: document.write; o'qish: company.read; tomonlik: bazada).
 */
type Yuk = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SANA = /^\d{4}-\d{2}-\d{2}$/;
const musbat = (v: unknown): number | null => (v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : null);
const sana = (v: unknown): string | null => (typeof v === 'string' && SANA.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const mtn = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export const KAFOLAT_TURLARI = ['avans', 'bajarish', 'kafolat_muddati', 'cmr', 'qurilish_xavfi', 'javobgarlik'] as const;
export const TOMON_ROLLARI = ['buyurtmachi', 'ijrochi', 'nazoratchi'] as const;
const BAND_HOLAT = ['kutilmoqda', 'topshirildi', 'yoq'] as const;
const NUQSON_HOLAT = ['jarayonda', 'bartaraf', 'tasdiqlandi', 'ochiq', 'bekor'] as const;
const TOPSHIRISH_HOLAT = ['yuborildi', 'qabul', 'rad'] as const;
const BAND_GURUH = ['kalit', 'hujjat', 'hisoblagich'] as const;

export const UK_RPC = {
  kafolatRoyxat: 't2_bitim_kafolat_royxat_v1', kafolatYoz: 't2_bitim_kafolat_yoz_v1',
  topshirishOl: 't2_bitim_topshirish_ol_v1', topshirishYarat: 't2_bitim_topshirish_yarat_v1', topshirishBand: 't2_bitim_topshirish_band_v1',
  topshirishOtish: 't2_bitim_topshirish_otish_v1', nuqsonYoz: 't2_bitim_nuqson_yoz_v1', nuqsonOtish: 't2_bitim_nuqson_otish_v1', nuqsonlar: 't2_bitim_nuqsonlar_v1',
  shartnomaHolat: 't2_bitim_nuqson_shartnoma_holat_v1', shartnomaObyekt: 't2_bitim_nuqson_shartnoma_obyekt_v1',
  shartnomaYoz: 't2_bitim_nuqson_shartnoma_yoz_v1', shartnomaOtish: 't2_bitim_nuqson_shartnoma_otish_v1',
} as const;

/** GET: kafolat=1 | topshirish=1&bitim_id | nuqsonlar=1 | kafolat_nuqson=1&(shartnoma_id | obyekt_id). Mos kelmasa null (chaqiruvchi eski yo'lga o'tadi); yaroqsiz bo'lsa xato matni. */
export function ukOqishSorovi(q: URLSearchParams): { rpc: string; yuk: Yuk } | string | null {
  const k = musbat(q.get('kompaniya_id'));
  if (q.get('kafolat') === '1') {
    if (!k) return 'kompaniya_id kerak';
    const ob = q.get('obyekt_id'); const sh = q.get('shartnoma_id'); const sinf = q.get('sinf');
    if (ob && !musbat(ob)) return 'obyekt_id notoʻgʻri';
    if (sh && !musbat(sh)) return 'shartnoma_id notoʻgʻri';
    if (sinf && sinf !== 'kafolat' && sinf !== 'sugurta') return 'sinf notoʻgʻri';
    return { rpc: UK_RPC.kafolatRoyxat, yuk: { p_kompaniya_id: k, p_obyekt_id: ob ? Number(ob) : null, p_shartnoma_id: sh ? Number(sh) : null, p_sinf: sinf || null, p_limit: 100 } };
  }
  if (q.get('topshirish') === '1') {
    const b = musbat(q.get('bitim_id'));
    if (!k || !b) return 'kompaniya_id va bitim_id kerak';
    return { rpc: UK_RPC.topshirishOl, yuk: { p_kompaniya_id: k, p_bitim_id: b } };
  }
  if (q.get('nuqsonlar') === '1') {
    if (!k) return 'kompaniya_id kerak';
    const h = q.get('holat');
    if (h && !(NUQSON_HOLAT as readonly string[]).includes(h)) return 'holat notoʻgʻri';
    return { rpc: UK_RPC.nuqsonlar, yuk: { p_kompaniya_id: k, p_holat: h || null, p_limit: 100 } };
  }
  if (q.get('kafolat_nuqson') === '1') {
    const sh = musbat(q.get('shartnoma_id')); const ob = musbat(q.get('obyekt_id'));
    if (!k || (sh == null) === (ob == null)) return 'kompaniya_id va shartnoma_id yoki obyekt_id kerak';
    return sh ? { rpc: UK_RPC.shartnomaHolat, yuk: { p_kompaniya_id: k, p_shartnoma_id: sh } } : { rpc: UK_RPC.shartnomaObyekt, yuk: { p_kompaniya_id: k, p_obyekt_id: ob, p_limit: 200 } };
  }
  return null;
}

/** POST (hisobli): amal -> RPC + yuk. Mos kelmasa null; yaroqsiz bo'lsa xato matni. actor/kompaniya tashqarida qo'shiladi. */
export function ukYozuvi(b: Yuk): { rpc: string; yuk: Yuk } | string | null {
  const op = String(b.operation_id ?? '');
  const bid = musbat(b.bitim_id);
  switch (b.amal) {
    case 'kafolat_yoz': {
      if (!UUID.test(op)) return 'operation_id kerak';
      const id = b.id == null ? null : musbat(b.id);
      if (b.id != null && !id) return 'id notoʻgʻri';
      if (!id && !(KAFOLAT_TURLARI as readonly string[]).includes(String(b.turi))) return 'tur notoʻgʻri';
      for (const m of ['muddat_boshi', 'muddat_tugash'] as const) if (b[m] != null && b[m] !== '' && !sana(b[m])) return m + ' notoʻgʻri';
      if (!id && !sana(b.muddat_tugash)) return 'muddat_tugash kerak';
      if (b.summa != null && b.summa !== '' && !(Number.isFinite(Number(b.summa)) && Number(b.summa) >= 0)) return 'summa notoʻgʻri';
      const sh = b.shartnoma_id == null || b.shartnoma_id === '' ? null : musbat(b.shartnoma_id);
      const ob = b.obyekt_id == null || b.obyekt_id === '' ? null : musbat(b.obyekt_id);
      if ((b.shartnoma_id != null && b.shartnoma_id !== '' && !sh) || (b.obyekt_id != null && b.obyekt_id !== '' && !ob)) return 'shartnoma_id/obyekt_id notoʻgʻri';
      if (!id && !sh && !ob) return 'shartnoma yoki obyekt kerak';
      if (b.holat != null && !['faol', 'yopilgan', 'bekor'].includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: UK_RPC.kafolatYoz, yuk: {
        p_operation_id: op, p_id: id, p_turi: id ? null : String(b.turi), p_emitent_nom: mtn(b.emitent_nom, 200), p_raqam: mtn(b.raqam, 80),
        // summa matn sifatida yuboriladi: JS float orqali yaxlitlanmasin (baza numeric(20,2)); hisob-kitob yo'q.
        p_summa: b.summa == null || b.summa === '' ? null : String(b.summa), p_shartnoma_id: sh, p_obyekt_id: ob, p_predmet: mtn(b.predmet, 200),
        p_muddat_boshi: sana(b.muddat_boshi), p_muddat_tugash: sana(b.muddat_tugash), p_izoh: mtn(b.izoh, 1000),
        p_kutilgan_versiya: musbat(b.versiya), p_holat: b.holat == null ? null : String(b.holat) } };
    }
    case 'topshirish_yarat': {
      if (!bid || !UUID.test(op)) return 'bitim_id va operation_id kerak';
      const oy = b.kafolat_oy == null || b.kafolat_oy === '' ? null : Number(b.kafolat_oy);
      if (oy != null && !(Number.isInteger(oy) && oy >= 0 && oy <= 120)) return 'kafolat_oy notoʻgʻri';
      if (b.sana != null && b.sana !== '' && !sana(b.sana)) return 'sana notoʻgʻri';
      return { rpc: UK_RPC.topshirishYarat, yuk: { p_bitim_id: bid, p_obyekt_id: musbat(b.obyekt_id), p_sana: sana(b.sana), p_kafolat_oy: oy, p_izoh: mtn(b.izoh, 1000), p_operation_id: op } };
    }
    case 'topshirish_band': {
      if (!bid) return 'bitim_id kerak';
      const id = b.band_id == null ? null : musbat(b.band_id);
      if (b.band_id != null && !id) return 'band_id notoʻgʻri';
      if (!id && !UUID.test(op)) return 'operation_id kerak';
      if (!id && !(BAND_GURUH as readonly string[]).includes(String(b.guruh))) return 'guruh notoʻgʻri';
      if (!id && !mtn(b.nom, 120)) return 'nom kerak';
      if (b.holat != null && !(BAND_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: UK_RPC.topshirishBand, yuk: { p_bitim_id: bid, p_band_id: id, p_guruh: id ? null : String(b.guruh), p_nom: id ? null : mtn(b.nom, 120),
        p_holat: b.holat == null ? null : String(b.holat), p_qiymat: typeof b.qiymat === 'string' ? b.qiymat.slice(0, 120) : null,
        p_izoh: typeof b.izoh === 'string' ? b.izoh.slice(0, 500) : null, p_operation_id: UUID.test(op) ? op : null } };
    }
    case 'topshirish_otish': {
      if (!bid || !UUID.test(op)) return 'bitim_id va operation_id kerak';
      if (!(TOPSHIRISH_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: UK_RPC.topshirishOtish, yuk: { p_bitim_id: bid, p_holat: String(b.holat), p_izoh: mtn(b.izoh, 1000), p_kutilgan_versiya: musbat(b.versiya), p_operation_id: op } };
    }
    case 'nuqson_yoz': {
      if (!bid || !UUID.test(op)) return 'bitim_id va operation_id kerak';
      if (!mtn(b.sarlavha, 200)) return 'sarlavha kerak';
      if (!sana(b.muddat)) return 'muddat kerak';
      if (b.masul_tomon != null && b.masul_tomon !== '' && !(TOMON_ROLLARI as readonly string[]).includes(String(b.masul_tomon))) return 'masul_tomon notoʻgʻri';
      if (b.kim != null && b.kim !== '' && !(TOMON_ROLLARI as readonly string[]).includes(String(b.kim))) return 'kim notoʻgʻri';
      return { rpc: UK_RPC.nuqsonYoz, yuk: { p_bitim_id: bid, p_sarlavha: mtn(b.sarlavha, 200), p_tavsif: mtn(b.tavsif, 2000), p_joy: mtn(b.joy, 200), p_muddat: sana(b.muddat),
        p_masul_tomon: mtn(b.masul_tomon, 20), p_masul_nom: mtn(b.masul_nom, 120), p_kim: mtn(b.kim, 20), p_operation_id: op } };
    }
    case 'nuqson_otish': {
      if (!bid || !musbat(b.nuqson_id) || !UUID.test(op)) return 'bitim_id, nuqson_id va operation_id kerak';
      if (!(NUQSON_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: UK_RPC.nuqsonOtish, yuk: { p_bitim_id: bid, p_nuqson_id: Number(b.nuqson_id), p_holat: String(b.holat), p_izoh: mtn(b.izoh, 1000), p_kutilgan_versiya: musbat(b.versiya), p_operation_id: op } };
    }
    case 'kafolat_nuqson_yoz': {
      const sh = musbat(b.shartnoma_id);
      if (!sh || !UUID.test(op)) return 'shartnoma_id va operation_id kerak';
      if (!mtn(b.sarlavha, 200)) return 'sarlavha kerak';
      if (!sana(b.muddat)) return 'muddat kerak';
      if (b.aniqlangan_sana != null && b.aniqlangan_sana !== '' && !sana(b.aniqlangan_sana)) return 'aniqlangan_sana notoʻgʻri';
      if (b.obyekt_id != null && b.obyekt_id !== '' && !musbat(b.obyekt_id)) return 'obyekt_id notoʻgʻri';
      return { rpc: UK_RPC.shartnomaYoz, yuk: { p_shartnoma_id: sh, p_obyekt_id: musbat(b.obyekt_id), p_sarlavha: mtn(b.sarlavha, 200), p_tavsif: mtn(b.tavsif, 2000), p_joy: mtn(b.joy, 200),
        p_muddat: sana(b.muddat), p_aniqlangan_sana: sana(b.aniqlangan_sana), p_asos_ref: mtn(b.asos_ref, 300), p_masul_nom: mtn(b.masul_nom, 120), p_operation_id: op } };
    }
    case 'kafolat_nuqson_otish': {
      if (!musbat(b.nuqson_id) || !musbat(b.versiya) || !UUID.test(op)) return 'nuqson_id, versiya va operation_id kerak';
      if (!(NUQSON_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: UK_RPC.shartnomaOtish, yuk: { p_nuqson_id: Number(b.nuqson_id), p_holat: String(b.holat), p_izoh: mtn(b.izoh, 1000), p_hujjat_ref: mtn(b.hujjat_ref, 300),
        p_kutilgan_versiya: Number(b.versiya), p_operation_id: op } };
    }
    default: return null;
  }
}

/** Mehmon (taklif havolasi sessiyasi): amal -> RPC + yuk. Sessiya xeshi tashqarida. null — bu amal bu yerga tegishli emas. */
export function ukEshikSorovi(b: Yuk, sessiyaX: string): { rpc: string; yuk: Yuk } | string | null {
  const op = String(b.operation_id ?? '');
  switch (b.amal) {
    case 'topshirish_ol': return { rpc: 't2_bitim_eshik_topshirish_ol_v1', yuk: { p_sessiya_xesh: sessiyaX } };
    case 'topshirish_band': {
      const id = musbat(b.band_id);
      if (!id) return 'band_id kerak';
      if (b.holat != null && !(BAND_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: 't2_bitim_eshik_topshirish_band_v1', yuk: { p_sessiya_xesh: sessiyaX, p_band_id: id, p_holat: b.holat == null ? null : String(b.holat),
        p_qiymat: typeof b.qiymat === 'string' ? b.qiymat.slice(0, 120) : null, p_izoh: typeof b.izoh === 'string' ? b.izoh.slice(0, 500) : null } };
    }
    case 'topshirish_otish':
      if (!UUID.test(op)) return 'operation_id kerak';
      if (!(TOPSHIRISH_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: 't2_bitim_eshik_topshirish_otish_v1', yuk: { p_sessiya_xesh: sessiyaX, p_holat: String(b.holat), p_izoh: mtn(b.izoh, 1000), p_kutilgan_versiya: musbat(b.versiya), p_operation_id: op } };
    case 'nuqson_yoz':
      if (!UUID.test(op)) return 'operation_id kerak';
      if (!mtn(b.sarlavha, 200)) return 'sarlavha kerak';
      if (!sana(b.muddat)) return 'muddat kerak';
      if (b.masul_tomon != null && b.masul_tomon !== '' && !(TOMON_ROLLARI as readonly string[]).includes(String(b.masul_tomon))) return 'masul_tomon notoʻgʻri';
      return { rpc: 't2_bitim_eshik_nuqson_yoz_v1', yuk: { p_sessiya_xesh: sessiyaX, p_sarlavha: mtn(b.sarlavha, 200), p_tavsif: mtn(b.tavsif, 2000), p_joy: mtn(b.joy, 200),
        p_muddat: sana(b.muddat), p_masul_tomon: mtn(b.masul_tomon, 20), p_masul_nom: mtn(b.masul_nom, 120), p_operation_id: op } };
    case 'nuqson_otish':
      if (!musbat(b.nuqson_id) || !UUID.test(op)) return 'nuqson_id va operation_id kerak';
      if (!(NUQSON_HOLAT as readonly string[]).includes(String(b.holat))) return 'holat notoʻgʻri';
      return { rpc: 't2_bitim_eshik_nuqson_otish_v1', yuk: { p_sessiya_xesh: sessiyaX, p_nuqson_id: Number(b.nuqson_id), p_holat: String(b.holat), p_izoh: mtn(b.izoh, 1000), p_kutilgan_versiya: musbat(b.versiya), p_operation_id: op } };
    default: return null;
  }
}

/**
 * boshqaruv.ts — EGASINING PLATFORMA BOSHQARUV PANELI shlyuzi (egasi, 2026-10-02).
 *
 * Tor va sanab o'tilgan: GET — o'qish bo'limlari, POST — o'zgartirish amallari. Ixtiyoriy RPC nomi qabul qilinmaydi.
 * Actor HAR DOIM sessiyadan; platforma superadmini tekshiruvi BAZADA har funksiyaning birinchi qatorida
 * (`_t2_boshqaruv_tekshir`) — shlyuz ruxsat bermaydi, faqat uzatadi. Token to'ldirish / obuna / demo — mavjud
 * /api/sb-yoz amallari orqali (ular ham superadminni bazada tekshiradi).
 */
import { cachedAuthority } from '../_shared/permission-policy';
import { tekshir } from '../_shared/auth';
import { supabaseBaseUrl } from '../_shared/supabase-url';

type Env = { SUPABASE_URL?: string; SUPABASE_KEY?: string; SESSIYA_KALIT: string };

const OQISH: Record<string, string> = {
  umumiy: 't2_boshqaruv_umumiy_v1',
  foydalanuvchilar: 't2_boshqaruv_foydalanuvchilar_v1',
  kompaniyalar: 't2_boshqaruv_kompaniyalar_v1',
  token: 't2_boshqaruv_token_daftar_v1',
  audit: 't2_boshqaruv_audit_v1',
  tolovlar: 't2_boshqaruv_tolovlar_v1',
  token_saga: 't2_boshqaruv_token_saga_v1',
  /* Egasi 2026-10-27: «Tizim xaritasi» ko'rish ruxsatlari ro'yxati (faqat superadmin, bazada tekshiriladi). */
  tizim_ruxsat: 't2_tizim_xaritasi_ruxsat_royxat_v1',
  /* Egasi 05.12: superadmin pulti — qo'lda kiritilgan platforma xarajatlari (Platforma #902). */
  xarajat: 't2_boshqaruv_xarajat_royxat_v1',
  /* Platforma #907: barcha kompaniyalar disk sarfi; hujjat daromadi — token daftaridan tur/kompaniya/oy kesimi. */
  disk: 't2_boshqaruv_disk_sarf_v1',
  hujjat_daromad: 't2_boshqaruv_hujjat_daromad_v1',
  /* Egasi 14.12: yangi foydalanuvchilar manbasi (first-touch: kanal x kampaniya x kun, so'nggi ro'yxatlar). Faqat superadmin, bazada tekshiriladi. */
  manba: 't2_boshqaruv_manba_v1',
  /* Egasi 08.12: kompaniya STIR tekshiruvi navbati va belgilari (faqat superadmin, bazada tekshiriladi). */
  stir_navbat: 't2_boshqaruv_stir_navbat_v1',
  /* «Kamchilik ayting» navbati (superadmin): ro'yxat+filtr, vazifa paketi (JSON), mukofot sozlamasi. */
  kamchilik: 't2_kamchilik_royxat_v1',
  kamchilik_paket: 't2_kamchilik_paket_v1',
  kamchilik_sozlama: 't2_kamchilik_sozlama_ol_v1',
  /* 15.12: «Shubhali ro'yxatlar» — sinov bonusi himoyasi: takroriy IP / telefon_band akkauntlar + sozlamalar (faqat superadmin, bazada tekshiriladi). */
  sinov_shubhali: 't2_token_sinov_shubhali_royxat_v1',
  /* Bitta odam = bitta akkaunt: shubhali juftliklar (faqat o'qish; superadmin bazada tekshiriladi). docs/BITTA_AKKAUNT.md */
  akkaunt_juftlik: 't2_akkaunt_shubha_royxat_v1',
  /* Huquqiy rozilik daftari: jami/to'liq/yo'q statistikasi va har foydalanuvchining hujjat versiyasi + vaqti (20270212004975). */
  rozilik: 't2_boshqaruv_rozilik_v1',
  /* 15.12: B2B schetlar va bizning rekvizitlar — (faqat superadmin, bazada tekshiriladi). */
  schetlar: 't2_token_schet_boshqaruv_royxat_v1',
  rekvizit: 't2_token_rekvizit_ol_v1',
  /* Egasi 18.12: obuna — rejalar (narx va limit raqamlari), so'rovlar, faol obunalar. Faqat superadmin (bazada tekshiriladi). */
  obuna: 't2_boshqaruv_obuna_v1',
  /* Egasi 18.12 (USD): obuna sozlamasi (k, kesh), kompaniya yuk narxlari, samarali limitlar (token raqamlari FAQAT shu yerda). Superadmin. */
  obuna_usd: 't2_boshqaruv_obuna_usd_v1',
};
const YOZISH: Record<string, string> = {
  foydalanuvchi_holat: 't2_boshqaruv_foydalanuvchi_holat_v1',
  azolik: 't2_boshqaruv_azolik_v1',
  narx: 't2_boshqaruv_narx_v2_saqla',
  sozlama: 't2_boshqaruv_sozlama_saqla_v1',
  tolov_hal: 't2_tolov_hal_qil_v1',
  token_saga_hal: 't2_boshqaruv_token_saga_hal_v1',
  tizim_ruxsat_ber: 't2_tizim_xaritasi_ruxsat_ber_v1',
  tizim_ruxsat_ol: 't2_tizim_xaritasi_ruxsat_ol_v1',
  xarajat_saqla: 't2_boshqaruv_xarajat_saqla_v1',
  stir_qaror: 't2_kompaniya_stir_qaror_v1',
  kamchilik_holat: 't2_kamchilik_holat_v1',
  kamchilik_sozlama_saqla: 't2_kamchilik_sozlama_saqla_v1',
  /* Sinov bonusini bekor qilish / berish (mavjud daftar funksiyalari + audit) va himoya sozlamalari. */
  sinov_amal: 't2_token_sinov_amal_v1',
  sinov_sozlama_saqla: 't2_token_sinov_sozlama_saqla_v1',
  /* Shubhali juftlik qarori: birlashtirish (dry_run — sinov), «boshqa odam» belgisi, muddat ichida qaytarish. */
  akkaunt_birlashtir: 't2_akkaunt_birlashtir_v1',
  akkaunt_boshqa_odam: 't2_akkaunt_boshqa_odam_v1',
  akkaunt_birlashtir_qaytar: 't2_akkaunt_birlashtir_qaytar_v1',
  /* Schet: to'landi (token kredit — mavjud t2_token_toldir_v1) yoki bekor; bizning rekvizitlar. */
  schet_holat: 't2_token_schet_holat_v1',
  rekvizit_saqla: 't2_token_rekvizit_saqla_v1',
  /* Egasi 18.12: obuna rejasi narxi/limiti, so'rovni tasdiqlash/rad, qo'lda berish/bekor (SINOV — onlayn to'lov yo'q). */
  obuna_reja_saqla: 't2_boshqaruv_obuna_reja_saqla_v1',
  obuna_sorov_hal: 't2_boshqaruv_obuna_sorov_hal_v1',
  obuna_ber: 't2_boshqaruv_obuna_ber_v1',
  obuna_bekor: 't2_boshqaruv_obuna_bekor_v1',
  /* Egasi 18.12 (USD): reja narxi (USD), kompaniya yuk narxi/kvotasi, limit koeffitsiyenti (k) va kesh muddati. */
  /* Tarifning barcha parametri bitta amalda (yoki yangi tarif). */
  obuna_tarif_saqla: 't2_boshqaruv_obuna_tarif_saqla_v1',
  obuna_narx_saqla: 't2_boshqaruv_obuna_narx_saqla_v1',
  obuna_yuk_saqla: 't2_boshqaruv_obuna_yuk_saqla_v1',
  obuna_sozlama_saqla: 't2_boshqaruv_obuna_sozlama_saqla_v1',
};
const OY = /^\d{4}-(0[1-9]|1[0-2])$/;
const MANBALAR = ['supabase', 'cloudflare_pages', 'cloudflare_workers', 'cloudflare_r2', 'ai_provayder', 'claude_obuna', 'boshqa'];
/** «YYYY-MM» → oyning 1-kuni (date). Noto'g'ri bo'lsa — null. */
export const oyBoshi = (v: unknown) => (OY.test(String(v ?? '')) ? `${String(v)}-01` : null);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const sonmi = (v: unknown) => v != null && v !== '' && Number.isSafeInteger(Number(v)) && Number(v) > 0;
const matn = (v: unknown, n: number) => (v == null ? null : String(v).slice(0, n));

/** Amal parametrlarini tekshirib, RPC yukiga aylantiradi (xato bo'lsa — matn). Testlanadi. */
export function yozishYuki(amal: string, so: Record<string, unknown>): Record<string, unknown> | string {
  switch (amal) {
    case 'foydalanuvchi_holat':
      if (!sonmi(so.foydalanuvchi_id) || !['faol', 'bekor'].includes(String(so.holat))) return 'foydalanuvchi_id va holat (faol/bekor) kerak';
      return { p_foydalanuvchi_id: Number(so.foydalanuvchi_id), p_holat: String(so.holat), p_sabab: matn(so.sabab, 300) };
    case 'azolik':
      if (!sonmi(so.foydalanuvchi_id) || !sonmi(so.kompaniya_id)) return 'foydalanuvchi_id va kompaniya_id kerak';
      return { p_foydalanuvchi_id: Number(so.foydalanuvchi_id), p_kompaniya_id: Number(so.kompaniya_id), p_rol: so.rol == null || so.rol === '' ? null : String(so.rol).slice(0, 30), p_sabab: matn(so.sabab, 300) };
    case 'narx': {
      const ixt = (v: unknown) => (v == null || v === '' ? null : Number(v));
      const [a, b, bs, mn] = [Number(so.asos_som), Number(so.birlik), Number(so.birlik_som), Number(so.min_som)];
      const [mx, f] = [ixt(so.max_som), ixt(so.foyda_foiz)];
      if (!/^[a-z0-9_]{2,40}$/.test(String(so.amal_kod || '')) || ![a, b, bs, mn].every(Number.isFinite) || (mx != null && !Number.isFinite(mx)) || (f != null && !Number.isFinite(f))) {
        return 'amal_kod, asos_som, birlik, birlik_som, min_som kerak';
      }
      return { p_amal: String(so.amal_kod), p_asos_som: a, p_birlik: Math.trunc(b), p_birlik_som: bs, p_min_som: mn, p_max_som: mx, p_foyda_foiz: f, p_faol: so.faol !== false };
    }
    case 'sozlama': {
      const [ts, f, bon, k] = [Number(so.token_som), Number(so.foyda_foiz), Number(so.royxat_bonus_token), Number(so.usd_kurs)];
      if (![ts, f, bon, k].every(Number.isFinite)) return 'token_som, foyda_foiz, royxat_bonus_token, usd_kurs kerak';
      return { p_token_som: ts, p_foyda_foiz: f, p_royxat_bonus: bon, p_usd_kurs: k, p_tolov_rekvizit: matn(so.tolov_rekvizit, 500) };
    }
    case 'tolov_hal':
      if (!sonmi(so.sorov_id) || !['tasdiqlandi', 'rad'].includes(String(so.qaror))) return 'sorov_id va qaror (tasdiqlandi/rad) kerak';
      return { p_sorov_id: Number(so.sorov_id), p_qaror: String(so.qaror), p_sabab: matn(so.sabab, 300) };
    case 'token_saga_hal': {
      const sabab = String(so.sabab ?? '').trim();
      if (!UUID.test(String(so.sarf_operation_id ?? '')) || !['qaytar', 'yakunlandi'].includes(String(so.qaror)) || sabab.length < 3) {
        return 'sarf_operation_id, qaror (qaytar/yakunlandi) va sabab (kamida 3 belgi) kerak';
      }
      return { p_sarf_operation_id: String(so.sarf_operation_id), p_qaror: String(so.qaror), p_sabab: sabab.slice(0, 500) };
    }
    case 'stir_qaror':
      if (!sonmi(so.kompaniya_id) || !['tasdiqla', 'rad'].includes(String(so.qaror)) || !UUID.test(String(so.operation_id ?? ''))) return 'kompaniya_id, qaror (tasdiqla/rad) va operation_id (uuid) kerak';
      return { p_kompaniya_id: Number(so.kompaniya_id), p_qaror: String(so.qaror), p_sabab: matn(so.sabab, 500), p_operation_id: String(so.operation_id) };
    case 'kamchilik_holat':
      if (!sonmi(so.id) || !['korildi', 'tasdiqlandi', 'takror', 'rad', 'tuzatildi'].includes(String(so.holat)) || !UUID.test(String(so.operation_id ?? ''))) return 'id, holat va operation_id (uuid) kerak';
      if (so.mukofot != null && so.mukofot !== '' && !(Number.isFinite(Number(so.mukofot)) && Number(so.mukofot) >= 0)) return 'mukofot manfiy bo\u2018lmagan son bo\u2018lishi kerak';
      return { p_id: Number(so.id), p_holat: String(so.holat), p_izoh: matn(so.izoh, 500), p_mukofot: so.mukofot == null || so.mukofot === '' ? null : Number(so.mukofot), p_takror_id: sonmi(so.takror_id) ? Number(so.takror_id) : null, p_operation_id: String(so.operation_id) };
    case 'kamchilik_sozlama_saqla':
      if (!/^[a-z_]{3,40}$/.test(String(so.kalit ?? '')) || !Number.isFinite(Number(so.qiymat)) || !UUID.test(String(so.operation_id ?? ''))) return 'kalit, qiymat va operation_id (uuid) kerak';
      return { p_kalit: String(so.kalit), p_qiymat: Number(so.qiymat), p_operation_id: String(so.operation_id) };
    case 'sinov_amal':
      if (!sonmi(so.foydalanuvchi_id) || !['bekor', 'ber'].includes(String(so.bonus_amal)) || String(so.sabab ?? '').trim().length < 3 || !UUID.test(String(so.operation_id ?? ''))) {
        return 'foydalanuvchi_id, bonus_amal (bekor/ber), sabab (kamida 3 belgi) va operation_id (uuid) kerak';
      }
      return { p_foydalanuvchi_id: Number(so.foydalanuvchi_id), p_amal: String(so.bonus_amal), p_sabab: String(so.sabab).trim().slice(0, 300), p_operation_id: String(so.operation_id) };
    case 'sinov_sozlama_saqla':
      if (!/^[a-z_]{3,40}$/.test(String(so.kalit ?? '')) || !Number.isFinite(Number(so.qiymat)) || !UUID.test(String(so.operation_id ?? ''))) return 'kalit, qiymat va operation_id (uuid) kerak';
      return { p_kalit: String(so.kalit), p_qiymat: Number(so.qiymat), p_operation_id: String(so.operation_id) };
    case 'akkaunt_birlashtir':
      if (!sonmi(so.asosiy_id) || !sonmi(so.ikkinchi_id) || Number(so.asosiy_id) === Number(so.ikkinchi_id) || String(so.sabab ?? '').trim().length < 3 || !UUID.test(String(so.operation_id ?? ''))) {
        return 'asosiy_id, ikkinchi_id (har xil), sabab (kamida 3 belgi) va operation_id (uuid) kerak';
      }
      // Faqat aniq `false` haqiqiy birlashtirish; qolgan hamma holat — sinov.
      return { p_asosiy_id: Number(so.asosiy_id), p_ikkinchi_id: Number(so.ikkinchi_id), p_sabab: String(so.sabab).trim().slice(0, 300), p_dry_run: so.dry_run !== false, p_operation_id: String(so.operation_id) };
    case 'akkaunt_boshqa_odam':
      if (!sonmi(so.a_id) || !sonmi(so.b_id) || Number(so.a_id) === Number(so.b_id) || String(so.sabab ?? '').trim().length < 3 || !UUID.test(String(so.operation_id ?? ''))) return 'a_id, b_id (har xil), sabab (kamida 3 belgi) va operation_id (uuid) kerak';
      return { p_a_id: Number(so.a_id), p_b_id: Number(so.b_id), p_sabab: String(so.sabab).trim().slice(0, 300), p_operation_id: String(so.operation_id) };
    case 'akkaunt_birlashtir_qaytar':
      if (!sonmi(so.birlashtirish_id) || String(so.sabab ?? '').trim().length < 3 || !UUID.test(String(so.operation_id ?? ''))) return 'birlashtirish_id, sabab (kamida 3 belgi) va operation_id (uuid) kerak';
      return { p_birlashtirish_id: Number(so.birlashtirish_id), p_sabab: String(so.sabab).trim().slice(0, 300), p_operation_id: String(so.operation_id) };
    case 'schet_holat':
      if (!sonmi(so.schet_id) || !['tolandi', 'bekor'].includes(String(so.qaror)) || !UUID.test(String(so.operation_id ?? ''))) return 'schet_id, qaror (tolandi/bekor) va operation_id (uuid) kerak';
      return { p_schet_id: Number(so.schet_id), p_qaror: String(so.qaror), p_sabab: matn(so.sabab, 300), p_operation_id: String(so.operation_id) };
    case 'rekvizit_saqla':
      if (!UUID.test(String(so.operation_id ?? ''))) return 'operation_id (uuid) kerak';
      return { p_nom: matn(so.nom, 200), p_inn: matn(so.inn, 20), p_mfo: matn(so.mfo, 10), p_hisob_raqam: matn(so.hisob_raqam, 40), p_bank: matn(so.bank, 200), p_manzil: matn(so.manzil, 300), p_direktor: matn(so.direktor, 150), p_operation_id: String(so.operation_id), p_qqs_foiz: so.qqs_foiz == null || so.qqs_foiz === '' ? 12 : Number(so.qqs_foiz), p_narx_qqs_bilan: so.narx_qqs_bilan === true };
    case 'tizim_ruxsat_ber':
    case 'tizim_ruxsat_ol':
      if (!sonmi(so.foydalanuvchi_id) || !UUID.test(String(so.operation_id ?? ''))) return 'foydalanuvchi_id va operation_id (uuid) kerak';
      return { p_foydalanuvchi_id: Number(so.foydalanuvchi_id), p_izoh: matn(so.izoh, 300), p_operation_id: String(so.operation_id) };
    case 'xarajat_saqla': {
      // Summa bo'sh — noma'lum (NULL), 0 emas. Manfiy bo'lmaydi (bazada ham CHECK).
      const oy = oyBoshi(so.oy);
      const nom = String(so.nom ?? '').trim();
      const summa = so.summa == null || so.summa === '' ? null : Number(so.summa);
      if (!oy || !MANBALAR.includes(String(so.manba)) || !nom || !['USD', 'UZS'].includes(String(so.valyuta)) || !UUID.test(String(so.operation_id ?? ''))) {
        return 'oy (YYYY-MM), manba, nom, valyuta (USD/UZS) va operation_id (uuid) kerak';
      }
      if (summa != null && (!Number.isFinite(summa) || summa < 0)) return 'summa manfiy bo‘lmagan son yoki bo‘sh (noma’lum) bo‘lishi kerak';
      return { p_oy: oy, p_manba: String(so.manba), p_nom: nom.slice(0, 120), p_summa: summa, p_valyuta: String(so.valyuta), p_izoh: matn(so.izoh, 300), p_operation_id: String(so.operation_id) };
    }
    case 'obuna_reja_saqla': {
      // Bo'sh — noma'lum (NULL), 0 emas. Manfiy bo'lmaydi (bazada ham CHECK).
      const ixt = (v: unknown) => (v == null || v === '' ? null : Number(v));
      const sonlar = [ixt(so.oylik_som), ixt(so.yillik_som), ixt(so.limit_5soat), ixt(so.limit_hafta)];
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(String(so.kod ?? '')) || !String(so.nom ?? '').trim() || !UUID.test(String(so.operation_id ?? ''))
          || sonlar.some((x) => x != null && (!Number.isFinite(x) || x < 0))
          || (so.daraja != null && so.daraja !== '' && !['shaxsiy', 'kompaniya'].includes(String(so.daraja)))
          || (so.imkoniyatlar != null && !(Array.isArray(so.imkoniyatlar) && so.imkoniyatlar.length <= 20 && so.imkoniyatlar.every((x) => typeof x === 'string')))) {
        return 'kod, nom, operation_id (uuid) kerak; narx/limit — manfiy bo‘lmagan son yoki bo‘sh';
      }
      const [oy, yil, l5, lh] = sonlar;
      return { p_kod: String(so.kod), p_nom: String(so.nom).trim().slice(0, 80), p_daraja: so.daraja ? String(so.daraja) : null, p_tavsif: matn(so.tavsif, 300),
        p_oylik_som: oy, p_yillik_som: yil, p_limit_5soat: l5, p_limit_hafta: lh, p_narx_belgilandi: so.narx_belgilandi === true,
        p_imkoniyatlar: Array.isArray(so.imkoniyatlar) ? (so.imkoniyatlar as string[]).map((x) => x.slice(0, 120)) : null,
        p_faol: so.faol !== false, p_operation_id: String(so.operation_id) };
    }
    case 'obuna_sorov_hal':
      if (!sonmi(so.sorov_id) || !['tasdiqlandi', 'rad'].includes(String(so.qaror)) || !UUID.test(String(so.operation_id ?? ''))) return 'sorov_id, qaror (tasdiqlandi/rad) va operation_id (uuid) kerak';
      return { p_sorov_id: Number(so.sorov_id), p_qaror: String(so.qaror), p_sabab: matn(so.sabab, 300), p_operation_id: String(so.operation_id) };
    case 'obuna_ber': {
      const orin = so.orinlar == null || so.orinlar === '' ? 1 : Number(so.orinlar);
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(String(so.reja_kod ?? '')) || !['oylik', 'yillik'].includes(String(so.davr)) || !UUID.test(String(so.operation_id ?? ''))
          || (!sonmi(so.kompaniya_id) && !sonmi(so.foydalanuvchi_id)) || !Number.isInteger(orin) || orin < 1 || orin > 1000) {
        return 'reja_kod, davr (oylik/yillik), kompaniya_id yoki foydalanuvchi_id, orinlar (1..1000) va operation_id (uuid) kerak';
      }
      return { p_reja_kod: String(so.reja_kod), p_kompaniya_id: sonmi(so.kompaniya_id) ? Number(so.kompaniya_id) : null,
        p_foydalanuvchi_id: sonmi(so.foydalanuvchi_id) ? Number(so.foydalanuvchi_id) : null, p_davr: String(so.davr), p_orinlar: orin, p_operation_id: String(so.operation_id) };
    }
    case 'obuna_tarif_saqla': {
      // Bo'sh — noma'lum (NULL), 0 emas. Yuk kvotasi/narxi bo'sh bo'lsa — xato (jim 0 bo'lib ketmaydi).
      const ixt = (v: unknown) => (v == null || v === '' ? null : Number(v));
      const yaroqsiz = (x: number | null) => x != null && (!Number.isFinite(x) || x < 0);
      const [oy, yil, l5, lh, tartib] = [ixt(so.oylik_usd), ixt(so.yillik_usd), ixt(so.limit_5soat), ixt(so.limit_hafta), ixt(so.tartib)];
      const imk = so.imkoniyatlar ?? [];
      const yuk = so.yuk ?? [];
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(String(so.kod ?? '')) || !String(so.nom ?? '').trim() || !UUID.test(String(so.operation_id ?? ''))
          || [oy, yil, l5, lh, tartib].some(yaroqsiz) || (tartib != null && !Number.isInteger(tartib))
          || (so.yangi === true && !['shaxsiy', 'kompaniya'].includes(String(so.daraja)))
          || !Array.isArray(imk) || imk.length > 20 || !imk.every((x) => typeof x === 'string')) {
        return 'kod, nom, operation_id (uuid) kerak; narx va limit — manfiy bo‘lmagan son yoki bo‘sh';
      }
      if (!Array.isArray(yuk) || yuk.length > 4) return 'yuk: ko‘pi bilan 4 o‘lchov';
      const qatorlar: Record<string, unknown>[] = [];
      for (const x of yuk as Record<string, unknown>[]) {
        const [kv, qd, qu] = [ixt(x?.kvota), ixt(x?.qadam), ixt(x?.qadam_usd)];
        if (!['azo', 'obyekt', 'disk_mb', 'sarf'].includes(String(x?.ulchov)) || kv == null || qd == null || qu == null || qd === 0 || [kv, qd, qu].some(yaroqsiz)) {
          return 'yuk: ulchov (azo/obyekt/disk_mb/sarf), kvota (>=0), qadam (>0), qadam_usd (>=0) kerak';
        }
        qatorlar.push({ ulchov: String(x.ulchov), kvota: kv, qadam: qd, qadam_usd: qu });
      }
      return { p_operation_id: String(so.operation_id), p_tarif: {
        kod: String(so.kod), yangi: so.yangi === true, daraja: so.daraja ? String(so.daraja) : null, nom: String(so.nom).trim().slice(0, 80), tavsif: matn(so.tavsif, 300),
        oylik_usd: oy, yillik_usd: yil, limit_5soat: l5, limit_hafta: lh, tartib, narx_belgilandi: so.narx_belgilandi === true, faol: so.faol !== false,
        imkoniyatlar: (imk as string[]).map((x) => x.trim().slice(0, 120)).filter(Boolean), yuk: qatorlar } };
    }
    case 'obuna_narx_saqla': {
      const ixt = (v: unknown) => (v == null || v === '' ? null : Number(v));
      const sonlar = [ixt(so.oylik_usd), ixt(so.yillik_usd), ixt(so.limit_asos_usd), ixt(so.limit_5soat), ixt(so.limit_hafta)];
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(String(so.kod ?? '')) || !UUID.test(String(so.operation_id ?? '')) || sonlar.some((x) => x != null && (!Number.isFinite(x) || x < 0))) {
        return 'kod, operation_id (uuid) kerak; narx (USD) va limit — manfiy bo‘lmagan son yoki bo‘sh';
      }
      const [oy, yil, asos, l5, lh] = sonlar;
      return { p_kod: String(so.kod), p_oylik_usd: oy, p_yillik_usd: yil, p_limit_asos_usd: asos, p_limit_5soat: l5, p_limit_hafta: lh,
        p_narx_belgilandi: so.narx_belgilandi === true, p_operation_id: String(so.operation_id), p_faol: typeof so.faol === 'boolean' ? so.faol : null };
    }
    case 'obuna_yuk_saqla': {
      const kv = Number(so.kvota), qd = Number(so.qadam), qu = Number(so.qadam_usd);
      if (!/^[a-z][a-z0-9_]{1,30}$/.test(String(so.kod ?? '')) || !['azo', 'obyekt', 'disk_mb', 'sarf'].includes(String(so.ulchov)) || !UUID.test(String(so.operation_id ?? ''))
          || !Number.isFinite(kv) || kv < 0 || !Number.isFinite(qd) || qd <= 0 || !Number.isFinite(qu) || qu < 0 || so.kvota === '' || so.qadam_usd === '') {
        return 'kod, ulchov (azo/obyekt/disk_mb/sarf), kvota (>=0), qadam (>0), qadam_usd (>=0) va operation_id (uuid) kerak';
      }
      return { p_kod: String(so.kod), p_ulchov: String(so.ulchov), p_kvota: kv, p_qadam: qd, p_qadam_usd: qu, p_operation_id: String(so.operation_id) };
    }
    case 'obuna_sozlama_saqla': {
      const k = Number(so.k), ho = Number(so.hafta_oy), ks = Number(so.yuk_kesh_soat);
      if (!Number.isFinite(k) || k <= 0 || !Number.isFinite(ho) || ho <= 0 || !Number.isInteger(ks) || ks < 0 || ks > 168 || !UUID.test(String(so.operation_id ?? ''))) {
        return 'k (>0), hafta_oy (>0), yuk_kesh_soat (0..168) va operation_id (uuid) kerak';
      }
      return { p_k: k, p_hafta_oy: ho, p_yuk_kesh_soat: ks, p_operation_id: String(so.operation_id) };
    }
    case 'obuna_bekor':
      if (!sonmi(so.obuna_id) || String(so.sabab ?? '').trim().length < 3 || !UUID.test(String(so.operation_id ?? ''))) return 'obuna_id, sabab (kamida 3 belgi) va operation_id (uuid) kerak';
      return { p_obuna_id: Number(so.obuna_id), p_sabab: String(so.sabab).trim().slice(0, 300), p_operation_id: String(so.operation_id) };
    default: return 'Amal ochiq emas';
  }
}

async function rpc(env: Env, nom: string, yuk: Record<string, unknown>): Promise<Response> {
  const r = await fetch(supabaseBaseUrl(env.SUPABASE_URL!) + '/rest/v1/rpc/' + nom, {
    method: 'POST', headers: { apikey: env.SUPABASE_KEY!, Authorization: 'Bearer ' + env.SUPABASE_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify(yuk),
  });
  const text = await r.text();
  if (!r.ok) {
    if (/SUPERADMIN_KERAK/.test(text)) return Response.json({ ok: false, code: 'SUPERADMIN_KERAK', error: 'Bu panel faqat platforma superadmini uchun' }, { status: 403 });
    // Migratsiya hali qo'llanmagan: ekran «yoqilmagan» deydi (faqat yangi akkaunt bo'limlari; boshqalari eskidek).
    if (nom.startsWith('t2_akkaunt_') && /PGRST202/.test(text)) return Response.json({ ok: false, code: 'FUNKSIYA_YOQ', error: 'Bu imkoniyat serverda hali yoqilmagan' }, { status: 503 });
    return Response.json({ ok: false, error: 'Server xatosi' }, { status: 502 });
  }
  let d: unknown = null;
  try { d = JSON.parse(text); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri javob' }, { status: 502 }); }
  if (d && typeof d === 'object' && !Array.isArray(d) && (d as { ok?: unknown }).ok === false) return Response.json(d);
  // Ba'zi RPC'lar o'zi { ok: true, natija } qaytaradi — ikki marta o'ralmasin (aks holda sahifa natija.natija ni kutmay yiqiladi).
  if (d && typeof d === 'object' && !Array.isArray(d) && (d as { ok?: unknown }).ok === true && 'natija' in d) return Response.json(d);
  return Response.json({ ok: true, natija: d });
}

async function actor(ctx: EventContext<Env, string, unknown>): Promise<number | Response> {
  if (!ctx.env.SUPABASE_URL || !ctx.env.SUPABASE_KEY) return Response.json({ ok: false, error: 'Server sozlanmagan' }, { status: 503 });
  const sess = cachedAuthority(ctx) ?? await tekshir(ctx.request.headers.get('Cookie'), ctx.env.SESSIYA_KALIT).catch(() => null);
  if (!sess) return Response.json({ ok: false, error: 'Kirish talab qilinadi' }, { status: 401 });
  if (!Number.isSafeInteger(sess.foydalanuvchi_id) || (sess.foydalanuvchi_id as number) <= 0) return Response.json({ ok: false, error: 'Sessiyada foydalanuvchi yo‘q' }, { status: 401 });
  return sess.foydalanuvchi_id as number;
}

export const onRequestGet: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  const u = new URL(ctx.request.url);
  const bolim = u.searchParams.get('bolim') || '';
  const nom = OQISH[bolim];
  if (!nom) return Response.json({ ok: false, error: 'Bo‘lim ochiq emas' }, { status: 400 });
  const yuk: Record<string, unknown> = { p_actor_id: a };
  const q = u.searchParams.get('qidiruv');
  const k = u.searchParams.get('kompaniya_id');
  const oldin = u.searchParams.get('oldin_id');
  if (bolim === 'foydalanuvchilar') yuk.p_qidiruv = q ? q.slice(0, 100) : null;
  if (bolim === 'token') yuk.p_kompaniya_id = sonmi(k) ? Number(k) : null;
  if (bolim === 'schetlar') { const h = u.searchParams.get('holat'); yuk.p_holat = h && /^[a-z]{2,15}$/.test(h) ? h : null; }
  if (bolim === 'tolovlar') { const h = u.searchParams.get('holat'); yuk.p_holat = h && /^[a-z]{2,15}$/.test(h) ? h : null; }
  if (bolim === 'disk') yuk.p_limit = 500;
  if (bolim === 'akkaunt_juftlik') yuk.p_limit = 100;
  if (bolim === 'rozilik') { yuk.p_limit = 100; yuk.p_qidiruv = q ? q.slice(0, 100) : null; }
  if (bolim === 'manba') { const kun = Number(u.searchParams.get('kun')); yuk.p_kun = Number.isInteger(kun) && kun >= 1 && kun <= 365 ? kun : 30; yuk.p_limit = 50; }
  if (bolim === 'kamchilik') {
    const f = (n: string) => { const v = u.searchParams.get(n); return v && /^[a-z_]{2,30}$/.test(v) ? v : null; };
    Object.assign(yuk, { p_holat: f('holat'), p_ogirlik: f('ogirlik'), p_modul: f('modul'), p_tur: f('tur'), p_oldin_id: sonmi(oldin) ? Number(oldin) : null });
  }
  if (bolim === 'kamchilik_paket') { const id = u.searchParams.get('id'); if (!sonmi(id)) return Response.json({ ok: false, error: 'id kerak' }, { status: 400 }); yuk.p_id = Number(id); }
  if (bolim === 'xarajat' || bolim === 'hujjat_daromad') Object.assign(yuk, { p_oy_dan: oyBoshi(u.searchParams.get('oy_dan')), p_oy_gacha: oyBoshi(u.searchParams.get('oy_gacha')) });
  if (bolim === 'audit') Object.assign(yuk, { p_qidiruv: q ? q.slice(0, 100) : null, p_kompaniya_id: sonmi(k) ? Number(k) : null, p_oldin_id: sonmi(oldin) ? Number(oldin) : null });
  return rpc(ctx.env, nom, yuk);
};

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  const a = await actor(ctx); if (a instanceof Response) return a;
  let so: Record<string, unknown> = {};
  try { so = await ctx.request.json(); } catch { return Response.json({ ok: false, error: 'Noto‘g‘ri so‘rov' }, { status: 400 }); }
  const amal = String(so.amal || '');
  const nom = YOZISH[amal];
  if (!nom) return Response.json({ ok: false, error: 'Amal ochiq emas' }, { status: 400 });
  const yuk = yozishYuki(amal, so);
  if (typeof yuk === 'string') return Response.json({ ok: false, error: yuk }, { status: 400 });
  return rpc(ctx.env, nom, { p_actor_id: a, ...yuk });
};

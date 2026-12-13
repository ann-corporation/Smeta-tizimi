/**
 * obyekt-paket-r2.ts — OBYEKT PAKETI R2 KESHI (ADR docs/architecture/OBYEKT_PAKET_OFFLINE_DESKTOP_V1.md §6, PR1c)
 *
 * Nega: t2_obyekt_paket_v1 katta obyektda 2-7 s (pg_stat_statements, 2026-12-13: t2_obyekt_paket_etag_v1 o'rtacha 6,9 s, eng ko'pi 29 s).
 * Paket 26k qatorli obyektda ~3 MB — bazadagi t2_hisob_kesh (1 MB/yozuv, jami 16 MB, baza 459/500 MB) ga sig'maydi, shuning uchun R2.
 *
 * Kalit: obyekt bo'yicha BITTA fayl (eski versiyalar yig'ilmaydi, tozalash/ro'yxat kerak emas):
 *   kesh/obyekt-paket/v1/<obyekt_id>.json   customMetadata.muhr = tananing O'Z snapshot muhri (t2_obyekt_paket_etag_v1 ETag sarlavhasi).
 * O'qish: joriy muhr (t2_obyekt_paket_muhr_v1, auth/tenant tekshirilgandan KEYIN) saqlangan muhrga AYNAN teng bo'lsagina tana beriladi.
 *   Muhr — 304 ishlatayotgan o'sha kompozit muhr (jurnal + kompaniya jurnali + kod xeshi + view ta'riflari + obyekt nomi): yangi qoida yo'q.
 * Tana foydalanuvchiga bog'liq emas: t2_obyekt_paket_v1 / t2_obyekt_nakrutka_v1 actor ni faqat a'zolik tekshiruviga ishlatadi.
 * Ruxsat har so'rovda shlyuzda (obyekt-paket.ts) va muhr RPC ichida (t2_actor_kompaniya_azo_tekshir) tekshiriladi — kesh ruxsatni chetlab o'tmaydi.
 * Har qanday R2 xatosi = kesh yo'q: oddiy bazaviy yo'lga tushiladi (fail-open faqat keshga, ruxsatga emas).
 * Function ichida JSON PARSE YO'Q: tana bayt sifatida saqlanadi va uzatiladi.
 */
import { paketMuhr } from './obyekt-etag';
import { r2Yoz } from './r2-saqlash';

export const PAKET_R2_PREFIKS = 'kesh/obyekt-paket/v1/';
/** 32 MB dan katta tana saqlanmaydi (bugungi eng katta paket ~3 MB). */
export const PAKET_R2_MAX_BAYT = 32 * 1024 * 1024;

export const paketR2Kalit = (obyektId: number) => PAKET_R2_PREFIKS + obyektId + '.json';

/** Saqlangan tana faqat muhr aynan mos kelsa qaytadi; aks holda null (va ochilgan oqim bekor qilinadi). */
export async function paketR2Ol(bucket: R2Bucket, obyektId: number, muhr: string): Promise<ReadableStream | null> {
  if (!paketMuhr(muhr)) return null;
  try {
    const obj = await bucket.get(paketR2Kalit(obyektId));
    if (!obj) return null;
    if (obj.customMetadata?.muhr !== muhr) { await obj.body.cancel().catch(() => {}); return null; }
    return obj.body;
  } catch {
    return null;
  }
}

/** Tana o'z muhri bilan yoziladi (bitta put — tana va muhr doim juft). Xato jim: kesh ixtiyoriy. */
export async function paketR2Yoz(bucket: R2Bucket, obyektId: number, muhr: string, tana: ReadableStream): Promise<boolean> {
  if (!paketMuhr(muhr)) { await tana.cancel().catch(() => {}); return false; }
  try {
    const bayt = await new Response(tana).arrayBuffer();
    if (bayt.byteLength === 0 || bayt.byteLength > PAKET_R2_MAX_BAYT) return false;
    await r2Yoz(bucket, paketR2Kalit(obyektId), bayt, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { muhr },
    });
    return true;
  } catch {
    return false;
  }
}

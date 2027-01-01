/**
 * Material solishtiruv (WP-10: T-11, T-13, T-15, T-16, D-06). Sof funksiyalar, server yo'q, pul yo'q.
 * Besh ustun: smeta normasi / qabul qilingan / chiqarilgan / M-29 bilan yozilgan / ob'ektdagi qoldiq.
 * Ob'ektdagi qoldiq = qabul qilingan - M-29 bilan yozilgan (yetkazilgan, lekin hali qurilishga ishlatilmagan).
 * Noma'lum — null (0 emas). Birliklar ombor-import lug'ati bilan bitta asosiy birlikka keltiriladi; keltirib bo'lmasa — null va sabab.
 */
import { nomKaliti } from '../ombor-moslash/moslash';
import { asosiyMiqdor, materialBirliklari, type MaterialBirlik } from '../ombor-import/birlik';
import type { BirlikLugati } from '../ombor-import/turlar';

export type MiqdorQator = { nomi: string | null; birligi: string | null; miqdor: number | null };
export type SolishtirKirish = {
  /** Smeta normasi bo'yicha jami (M-29 hisobidan: normaJami). */
  norma: readonly MiqdorQator[];
  /** Ombor kirimi (prixod, tasdiqlangan). */
  qabul: readonly MiqdorQator[];
  /** Ombordan har qanday chiqim (rasxod). */
  chiqarilgan: readonly MiqdorQator[];
  /** M-29 bilan yozilgan chiqim; null — o'qib bo'lmadi (noma'lum). */
  m29: readonly MiqdorQator[] | null;
};
export type SolishtirQator = {
  kalit: string; nomi: string; birligi: string | null;
  norma: number | null; qabul: number | null; chiqarilgan: number | null; m29: number | null;
  /** Ob'ektda yetkazilgan, lekin M-29 bilan yozilmagan (hali o'rnatilmagan) qoldiq. */
  obyektQoldiq: number | null;
  /** true — birliklarni bitta birlikka keltirib bo'lmadi, ustunlar null. */
  birlikNizo: boolean;
  /** true — miqdori yozilmagan kirim bor: qabul noma'lum («kirim yo'q» emas). */
  qabulNomalum?: true;
};

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const bosh = (x: string | null | undefined) => !String(x ?? '').trim();

/** Beshta ustunli solishtiruv: har material bitta qator. */
export function materialSolishtir(k: SolishtirKirish, lugat?: BirlikLugati): SolishtirQator[] {
  const hammasi = [k.norma, k.qabul, k.chiqarilgan, ...(k.m29 ? [k.m29] : [])].flat();
  const birlik = materialBirliklari(hammasi.map((q, indeks) => ({ indeks, nomi: q.nomi, birligi: q.birligi })), lugat);
  const nomlar = new Map<string, string>();
  for (const q of hammasi) if (!bosh(q.nomi)) { const kl = nomKaliti(q.nomi as string); if (!nomlar.has(kl)) nomlar.set(kl, String(q.nomi).trim()); }

  const yig = (royxat: readonly MiqdorQator[], kalit: string, mb: MaterialBirlik | undefined): { qiymat: number | null; nizo: boolean; nomalum: boolean } => {
    let s: number | null = null, nizo = false, nomalum = false;
    for (const q of royxat) {
      if (bosh(q.nomi) || nomKaliti(q.nomi as string) !== kalit) continue;
      if (q.miqdor == null) { nomalum = true; continue; } // bittasi noma'lum — jami ham noma'lum (qisman son chiqmaydi)
      const m = asosiyMiqdor(q.miqdor, q.birligi, mb, lugat);
      if (m == null) { nizo = true; continue; }
      s = (s ?? 0) + m;
    }
    return { qiymat: s == null || nomalum ? null : r6(s), nizo, nomalum };
  };

  const out: SolishtirQator[] = [];
  for (const [kalit, nomi] of nomlar) {
    const mb = birlik.get(kalit);
    const n = yig(k.norma, kalit, mb), q = yig(k.qabul, kalit, mb), c = yig(k.chiqarilgan, kalit, mb);
    const m = k.m29 ? yig(k.m29, kalit, mb) : { qiymat: null, nizo: false, nomalum: true };
    const nizo = n.nizo || q.nizo || c.nizo || m.nizo;
    // M-29 ro'yxati o'qilgan, lekin shu materialga yozuv yo'q — yozilgani 0 (ma'lum), o'qilmagan bo'lsa null.
    const m29 = m.nomalum ? null : (m.qiymat ?? 0);
    out.push({
      kalit, nomi, birligi: mb?.asosiy ?? null, norma: n.qiymat, qabul: q.qiymat, chiqarilgan: c.qiymat, m29,
      obyektQoldiq: q.qiymat != null && m29 != null && !nizo ? r6(q.qiymat - m29) : null,
      birlikNizo: nizo || (mb?.nizo != null), ...(q.nomalum ? { qabulNomalum: true as const } : {}),
    });
  }
  return out.sort((a, b) => a.nomi.localeCompare(b.nomi, 'ru'));
}

/**
 * Ombor harakatlaridan va M-29 izidan solishtiruv kirishi. `norma` — M-29 hisobi materiallari (normaJami).
 * `izi` null — M-29 yozuvlari o'qilmadi (ustun noma'lum). Faqat m29_hujjat_id bor chiqimlar "M-29 bilan yozilgan" hisoblanadi.
 */
export function solishtiruvKirishiQur(p: {
  norma: ReadonlyArray<{ nom: string; birlik: string | null; normaJami: number | null }>;
  sklad: ReadonlyArray<{ operatsiya: string; nomi: string | null; birligi: string | null; obyomi: number | null }>;
  izi: ReadonlyArray<{ nomi: string; birligi: string | null; miqdor: number; m29_hujjat_id: number | null }> | null;
}): SolishtirKirish {
  const sk = (op: string): MiqdorQator[] => p.sklad.filter((s) => s.operatsiya === op).map((s) => ({ nomi: s.nomi, birligi: s.birligi, miqdor: s.obyomi }));
  return {
    norma: p.norma.map((m) => ({ nomi: m.nom, birligi: m.birlik, miqdor: m.normaJami })),
    qabul: sk('prixod'), chiqarilgan: sk('rasxod'),
    m29: p.izi == null ? null : p.izi.filter((c) => c.m29_hujjat_id != null).map((c) => ({ nomi: c.nomi, birligi: c.birligi, miqdor: c.miqdor })),
  };
}

export type KamSabab =
  /** Ob'ektga umuman kirim yo'q. */
  | 'KIRIM_YOQ'
  /** Kirim bor, lekin F-2 uchun yetmaydi. */
  | 'KIRIM_KAM'
  /** Birliklar bitta birlikka keltirilmadi — taqqoslab bo'lmaydi. */
  | 'BIRLIK_NIZO'
  /** Qoldiq (kirim - M-29) o'qilmadi. */
  | 'QOLDIQ_NOMA_LUM';
export type KamQator = { nomi: string; birligi: string | null; kerak: number; bor: number | null; yetmaydi: number | null; sabab: KamSabab };

/**
 * F-2 (qoralama) uchun kerakli material, ob'ektdagi qoldiqdan ko'p bo'lsa — kam materiallar ro'yxati (T-11).
 * Har qatorda sabab (T-13): kirim yo'q / kam / birlik nizosi / noma'lum.
 * `kerak` — shu F-2 ning norma sarfi. Yetarli materiallar ro'yxatga kirmaydi.
 */
/**
 * Shu F-2 uchun hali KERAK bo'ladigan miqdor: oy M-29 hujjati bilan yozib bo'lingan sarf qayta talab qilinmaydi (aks holda ishlatilgan
 * material «yetmaydi» bo'lib chiqadi). Oyda bir nechta F-2 bo'lsa: oy ehtiyojining yozilmagan qismidan oshmaydi. Birligi mos kelmagan yozuv ayrilmaydi.
 */
export function qolganKerak(kerak: readonly MiqdorQator[], oyKerak: readonly MiqdorQator[], oyYozilgan: readonly MiqdorQator[], lugat?: BirlikLugati): MiqdorQator[] {
  const hammasi = [...kerak, ...oyKerak, ...oyYozilgan];
  const birlik = materialBirliklari(hammasi.map((q, indeks) => ({ indeks, nomi: q.nomi, birligi: q.birligi })), lugat);
  const yig = (l: readonly MiqdorQator[], kl: string): number | null => {
    let s = 0;
    for (const q of l) {
      if (bosh(q.nomi) || nomKaliti(q.nomi as string) !== kl) continue;
      const m = q.miqdor == null ? null : asosiyMiqdor(q.miqdor, q.birligi, birlik.get(kl), lugat);
      if (m == null) return null;
      s += m;
    }
    return s;
  };
  const korilgan = new Set<string>();
  const out: MiqdorQator[] = [];
  for (const q of kerak) {
    if (bosh(q.nomi)) { out.push(q); continue; }
    const kl = nomKaliti(q.nomi as string);
    const y = yig(oyYozilgan, kl), oy = yig(oyKerak, kl), shu = yig(kerak, kl), asosiy = birlik.get(kl)?.asosiy ?? null;
    if (!y || oy == null || shu == null || !asosiy) { out.push(q); continue; }
    if (korilgan.has(kl)) continue;
    korilgan.add(kl);
    out.push({ nomi: q.nomi, birligi: asosiy, miqdor: r6(Math.min(shu, Math.max(0, oy - y))) });
  }
  return out;
}

export function kamMateriallar(kerak: readonly MiqdorQator[], solishtiruv: readonly SolishtirQator[], lugat?: BirlikLugati): KamQator[] {
  const birlik = materialBirliklari(kerak.map((q, indeks) => ({ indeks, nomi: q.nomi, birligi: q.birligi })), lugat);
  const byKalit = new Map(solishtiruv.map((s) => [s.kalit, s]));
  const jami = new Map<string, { nomi: string; birligi: string | null; miqdor: number; nizo: boolean }>();
  for (const q of kerak) {
    if (bosh(q.nomi) || q.miqdor == null || q.miqdor <= 1e-9) continue;
    const kl = nomKaliti(q.nomi as string);
    const s = byKalit.get(kl);
    // Kerakni solishtiruv birligiga keltiramiz (solishtiruvning asosiy birligi bilan bir lug'at).
    const mb = birlik.get(kl);
    const mbS: MaterialBirlik | undefined = s?.birligi ? { material: kl, asosiy: s.birligi, nizo: null, tanilmagan: [] } : mb;
    const m = asosiyMiqdor(q.miqdor, q.birligi, mbS, lugat);
    const x = jami.get(kl) ?? { nomi: String(q.nomi).trim(), birligi: mbS?.asosiy ?? q.birligi, miqdor: 0, nizo: false };
    if (m == null) x.nizo = true; else x.miqdor += m;
    jami.set(kl, x);
  }
  const out: KamQator[] = [];
  for (const [kl, x] of jami) {
    const s = byKalit.get(kl);
    const kerakM = r6(x.miqdor);
    if (x.nizo || s?.birlikNizo) { out.push({ nomi: x.nomi, birligi: x.birligi, kerak: kerakM, bor: null, yetmaydi: null, sabab: 'BIRLIK_NIZO' }); continue; }
    if (s?.qabulNomalum) { out.push({ nomi: x.nomi, birligi: x.birligi, kerak: kerakM, bor: null, yetmaydi: null, sabab: 'QOLDIQ_NOMA_LUM' }); continue; }
    if (!s || s.qabul == null || s.qabul <= 1e-9) { out.push({ nomi: x.nomi, birligi: x.birligi, kerak: kerakM, bor: s?.qabul == null ? null : 0, yetmaydi: kerakM, sabab: 'KIRIM_YOQ' }); continue; }
    if (s.obyektQoldiq == null) { out.push({ nomi: x.nomi, birligi: x.birligi, kerak: kerakM, bor: null, yetmaydi: null, sabab: 'QOLDIQ_NOMA_LUM' }); continue; }
    if (kerakM > s.obyektQoldiq + 1e-9) out.push({ nomi: x.nomi, birligi: x.birligi, kerak: kerakM, bor: s.obyektQoldiq, yetmaydi: r6(kerakM - s.obyektQoldiq), sabab: 'KIRIM_KAM' });
  }
  return out.sort((a, b) => a.nomi.localeCompare(b.nomi, 'ru'));
}

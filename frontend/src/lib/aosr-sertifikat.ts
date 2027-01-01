/**
 * aosr-sertifikat.ts — kirish nazoratidagi sifat hujjati ↔ aktdagi material (sof mantiq). Bitta qoida hamma joyda (SQL `_t2_aosr_toldir_v1` bilan bir xil):
 *   · yozuv shu material qatoriga bog'langan — mos;
 *   · yozuv ISHning o'ziga bog'langan yoki hech narsaga bog'lanmagan — faqat material nomi aynan mos bo'lsa;
 *   · rad etilgan, qaytarilgan va raqamsiz yozuv olinmaydi. Raqam o'ylab topilmaydi.
 */
import { SERTIFIKAT_RU, type NazoratYozuv } from './quruvchi/sifat';
import { qoralamaTanlangandan } from './aosr-qoralama';
import { materialTokenlar } from './ijro-qoida';
import type { AosrCoverage } from '../api/t2-aosr';

type Sert = Pick<NazoratYozuv, 'qatorId' | 'nomi' | 'holat' | 'natija' | 'sertifikatRaqam' | 'sertifikatTuri' | 'sertifikatSana' | 'sertifikatBergan'>;
export type MaterialQator = { qator_id: number; nom: string | null };

export const materialKalit = (s: string | null | undefined) => (s ?? '').replace(/[\s\u00a0]+/g, ' ').trim().toLocaleLowerCase('ru-RU');
const kunRu = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
/** Akt matnida «;» — material ajratuvchi: hujjat raqamida uchrasa ro'yxatni buzmasin. */
const bandsiz = (s: string) => s.replace(/[;\r\n]+/g, ',').trim();

/** Material qatorining sifat hujjatlari. `ishId` — material turgan ish (ota qator); noma'lum bo'lsa ish orqali bog'lash qo'llanmaydi. */
export const materialSertifikatlari = <T extends Sert>(c: MaterialQator, yozuvlar: readonly T[], ishId?: number | null): T[] => yozuvlar.filter((y) =>
  y.holat === 'faol' && y.natija !== 'rad' && !!y.sertifikatRaqam
  && (y.qatorId === c.qator_id || ((y.qatorId == null || (ishId != null && y.qatorId === ishId)) && !!materialKalit(c.nom) && materialKalit(y.nomi) === materialKalit(c.nom))));

export const sertifikatMatni = (y: Pick<Sert, 'sertifikatTuri' | 'sertifikatRaqam' | 'sertifikatSana'>): string =>
  `${SERTIFIKAT_RU[y.sertifikatTuri ?? 'sertifikat']} № ${bandsiz(y.sertifikatRaqam ?? '')}${y.sertifikatSana ? ` от ${kunRu(y.sertifikatSana)}` : ''}`;

export const pasportMatni = (c: MaterialQator, yozuvlar: readonly NazoratYozuv[], ishId?: number | null): string =>
  [...new Set(materialSertifikatlari(c, yozuvlar, ishId).map(sertifikatMatni))].join(', ');

/** Aktning 3-bandi: «Арматура — 1,2 т (Сертификат № 5 от 01.02.2026); …». `pasportli` — hujjati topilgan material soni. */
export function materiallarMatni(resurslar: readonly AosrCoverage[], yozuvlar: readonly NazoratYozuv[], ishOf: (qatorId: number) => number | null | undefined): { matn: string; pasportli: number } {
  let pasportli = 0;
  const bandlar = resurslar.map((r) => {
    const asos = qoralamaTanlangandan([r]).materiallar ?? '';
    const hujjat = pasportMatni(r, yozuvlar, ishOf(r.qator_id));
    if (hujjat) pasportli += 1;
    return hujjat && asos ? `${asos} (${hujjat})` : asos;
  }).filter(Boolean);
  return { matn: materialTokenlar(bandlar.join('; ')).join('; '), pasportli };
}

/* ── Ilova jadvali ───────────────────────────────────────────────── */
export type MaterialHujjat = { material: string; raqam: string; sana: string; bergan: string };
const HUJJAT_RE = /(?:Сертификат|Паспорт|Декларация)\s*№\s*([^,()]+?)(?:\s+от\s+(\d{2}\.\d{2}\.\d{4}))?(?=[,)]|$)/gi;

/**
 * Akt materiali (3-band bo'lagi) → ilova ustunlari. Manba: shu aktga bog'langan material qatorlarining kirish nazorati; u bo'lmasa — aktning
 * o'z matnidagi raqam/sana. Topilmasa katak bo'sh (chop etilganda qo'lda to'ldiriladi).
 */
export function materialHujjatlari(tokenlar: readonly string[], qatorlar: readonly MaterialQator[], yozuvlar: readonly NazoratYozuv[], ishOf: (qatorId: number) => number | null | undefined): MaterialHujjat[] {
  return tokenlar.map((tk) => {
    const nom = tk.split(/\s+—\s+|\s*\((?=Сертификат|Паспорт|Декларация)/i)[0];
    const q = qatorlar.filter((c) => materialKalit(c.nom) === materialKalit(nom));
    const topildi = [...new Map(q.flatMap((c) => materialSertifikatlari(c, yozuvlar, ishOf(c.qator_id))).map((y) => [sertifikatMatni(y), y] as const)).values()];
    const material = tk.replace(/\s*\((?=Сертификат|Паспорт|Декларация)[^)]*\)\s*$/i, '');
    if (topildi.length) {
      return { material, raqam: topildi.map((y) => bandsiz(y.sertifikatRaqam ?? '')).join('\n'), sana: topildi.map((y) => (y.sertifikatSana ? kunRu(y.sertifikatSana) : '—')).join('\n').replace(/^—$/, ''),
        bergan: topildi.map((y) => y.sertifikatBergan ?? '—').join('\n').replace(/^—$/, '') };
    }
    const m = [...tk.matchAll(HUJJAT_RE)];
    return m.length ? { material, raqam: m.map((x) => x[1].trim()).join('\n'), sana: m.map((x) => x[2] ?? '—').join('\n').replace(/^—$/, ''), bergan: '' } : { material: tk, raqam: '', sana: '', bergan: '' };
  });
}

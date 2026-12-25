/**
 * katak-xarita.ts — egasining АКТ shablonidagi (ШНК 3.01.01-22 Прил.6) KATAK XARITASI.
 *
 * Manba: Google Apps Script «AKT ULTRA» generatori (repo: `Akt generator/Code.js`, `CONFIG`):
 *   CONFIG.CELLS              -> CELLS_COMMON   (ikkala variantda bir xil kataklar)
 *   CONFIG.COMMISSION_NO_SUB / SIGN_NO_SUB     -> CELLS_NO_SUB   (subpudratchisiz, shablon TEMPLATE_NO_SUB_SHEET)
 *   CONFIG.COMMISSION_WITH_SUB / SIGN_WITH_SUB -> CELLS_WITH_SUB (subpudratchili, shablon TPL_WITH_SUB)
 * Generatordagi nomlar bilan moslik: GEN = `smo` (subpudratchisiz) / `bosh_pudratchi` (subpudratchili), TEX = `texnadzor`,
 * PROJ = `loyihachi`, SUB = `subpudratchi`, ORG = `tashkilot` (blank A24).
 *
 * YANGI MAYDON QO'SHISH (masalan yangi tur yoki sinov maydoni): (1) CELLS_COMMON ga katak, (2) UMUMIY_QOIDALAR ga bitta qator
 * (qiymat funksiyasi). Boshqa joy o'zgarmaydi. `null` qaytarsa shablondagi qiymat qoladi: ma'lumot kataklari shablonda BO'SH
 * (sanalarda to'ldirish chizig'i). Shablonga hech qachon real loyiha matni yozilmaydi (shablon-meros.test.ts).
 */
import { aosrSana, obyektMatni, AOSR_SARLAVHA, type AosrKirish, type AosrKomissiyaAzo } from '../aosr-export';
import { birinchiBand } from './sinov-matn';

export const CELLS_COMMON = {
  /** I2 — yuqori o'ng burchakdagi qisqa obyekt yozuvi (generator yozmaydi; QURAI da bo'lsa yoziladi). */
  sarlavhaObyekt: 'I2',
  /** A6 — «АКТ ОСВИДЕТЕЛЬСТВОВАНИЯ СКРЫТЫХ РАБОТ № …» */
  sarlavha: 'A6',
  /** A7 — ish nomi */
  ishNomi: 'A7',
  /** D9 — obyekt nomi va joylashuvi */
  obyekt: 'D9',
  /** F11 — akt sanasi (generatorda END_DATE) */
  aktSana: 'F11',
  /** B31 — 1-band: taqdim etilgan ishlar (generator PROGRESS) */
  ishTavsifi: 'B31',
  /** A33 — 2-band: loyiha hujjati */
  loyihaHujjati: 'A33',
  /** A38 — 3-band: materiallar */
  materiallar: 'A38',
  /** A42 — 4-band: chetlanishlar */
  chetlanishlar: 'A42',
  /** E45 — boshlanish sanasi */
  boshlanishSana: 'E45',
  /** E46 — tugash sanasi */
  tugashSana: 'E46',
  /** A50 — keyingi ishlar */
  keyingiIshlar: 'A50',
} as const;

export type KatakKalit = keyof typeof CELLS_COMMON;

type RolKatak = { komissiya: Record<string, string>; imzo: Record<string, string>; tashkilot: string };

/** Subpudratchisiz blank: SMO(GEN) A13, texnadzor A17, loyihachi A21, tashkilot A24; imzolar F55/F58/F61. */
export const CELLS_NO_SUB: RolKatak = {
  komissiya: { smo: 'A13', texnadzor: 'A17', loyihachi: 'A21' },
  tashkilot: 'A24',
  imzo: { smo: 'F55', texnadzor: 'F58', loyihachi: 'F61' },
};

/** Subpudratchili blank: subpudratchi A13, bosh pudratchi A16, texnadzor A19, loyihachi A22, tashkilot A24; imzolar F55/F58/F61/F64. */
export const CELLS_WITH_SUB: RolKatak = {
  komissiya: { subpudratchi: 'A13', bosh_pudratchi: 'A16', texnadzor: 'A19', loyihachi: 'A22' },
  tashkilot: 'A24',
  imzo: { subpudratchi: 'F55', bosh_pudratchi: 'F58', texnadzor: 'F61', loyihachi: 'F64' },
};

const toza = (s: string | null | undefined): string => (s ?? '').trim();
const bosh = (s: string | null | undefined): string | null => toza(s) || null;

/** Generator `quoteOrg_`. */
export const tashkilotQavsli = (nom: string | null | undefined): string => {
  const s = toza(nom);
  if (!s) return '';
  return s.startsWith('«') && s.endsWith('»') ? s : `«${s}»`;
};

/** FIO yo'q bo'lganda blankdagi to'ldirish chizig'i (egasining namuna aktlaridagi kabi). */
export const FIO_CHIZIQ = '______________________';

/** Generator `buildCommissionLine_`: "FIO - lavozim «tashkilot»"; FIO yo'q bo'lsa chiziq. */
export function komissiyaQatori(a: Pick<AosrKomissiyaAzo, 'fio' | 'lavozim' | 'tashkilot'> | undefined): string {
  const f = toza(a?.fio) || FIO_CHIZIQ;
  const p = toza(a?.lavozim);
  const o = tashkilotQavsli(a?.tashkilot);
  if (p && o) return `${f} - ${p} ${o}`;
  if (p) return `${f} - ${p}`;
  if (o) return `${f} ${o}`;
  return f;
}

/** Sana: bor bo'lsa «dd» месяца yyyy г.; yo'q bo'lsa null (shablondagi «____._______.20__» qoladi). */
const sanaQiymat = (iso: string | null | undefined): string | null => (/^\d{4}-\d{2}-\d{2}/.test(iso ?? '') ? aosrSana(iso) : null);

type Qoida = { katak: string; qiymat: (k: AosrKirish) => string | null };

/** Umumiy maydonlar: har biri bitta qator. Yangi maydon — shu yerga bitta qator qo'shiladi. */
export const UMUMIY_QOIDALAR: readonly Qoida[] = [
  { katak: CELLS_COMMON.sarlavhaObyekt, qiymat: (k) => bosh(k.sarlavhaObyekt) },
  { katak: CELLS_COMMON.sarlavha, qiymat: (k) => `${AOSR_SARLAVHA[k.tur ?? 'aosr']} № ${toza(k.raqam)}${toza(k.seriyaNom) ? ` (${toza(k.seriyaNom)})` : ''}`.trim() },
  { katak: CELLS_COMMON.ishNomi, qiymat: (k) => bosh(k.ishNomi) },
  { katak: CELLS_COMMON.obyekt, qiymat: (k) => bosh(obyektMatni(k)) },
  { katak: CELLS_COMMON.aktSana, qiymat: (k) => sanaQiymat(k.tugashSana ?? k.sana) },
  { katak: CELLS_COMMON.ishTavsifi, qiymat: (k) => birinchiBand(k) },
  { katak: CELLS_COMMON.loyihaHujjati, qiymat: (k) => bosh([toza(k.loyihaTashkiloti), toza(k.loyihaHujjati)].filter(Boolean).join(', ')) },
  { katak: CELLS_COMMON.materiallar, qiymat: (k) => bosh(k.materiallar) },
  { katak: CELLS_COMMON.chetlanishlar, qiymat: (k) => toza(k.chetlanishlar) || 'Нет' },
  { katak: CELLS_COMMON.boshlanishSana, qiymat: (k) => sanaQiymat(k.boshlanishSana) },
  { katak: CELLS_COMMON.tugashSana, qiymat: (k) => sanaQiymat(k.tugashSana) },
  { katak: CELLS_COMMON.keyingiIshlar, qiymat: (k) => bosh(k.keyingiIshlar) },
];

export type Variant = 'subpudratchili' | 'subpudratchisiz';
export const variantOl = (k: Pick<AosrKirish, 'blankVarianti'>): Variant => (k.blankVarianti === 'subpudratchili' ? 'subpudratchili' : 'subpudratchisiz');
export const variantKataklari = (v: Variant): RolKatak => (v === 'subpudratchili' ? CELLS_WITH_SUB : CELLS_NO_SUB);

/** Generatordagi GEN: subpudratchisiz blankda `smo`, bo'lmasa `bosh_pudratchi`. */
function rolAzosi(azolar: readonly AosrKomissiyaAzo[], rol: string): AosrKomissiyaAzo | undefined {
  const topil = (r: string) => azolar.find((a) => a.rol === r);
  return rol === 'smo' ? topil('smo') ?? topil('bosh_pudratchi') : topil(rol);
}

/** Akt -> {katak: matn}. Faqat yoziladigan kataklar (null qiymat kiritilmaydi — shablon qiymati qoladi). */
export function aktKataklari(k: AosrKirish): { variant: Variant; kataklar: Map<string, string> } {
  const variant = variantOl(k);
  const xarita = variantKataklari(variant);
  const m = new Map<string, string>();
  for (const q of UMUMIY_QOIDALAR) {
    const v = q.qiymat(k);
    if (v != null) m.set(q.katak, v);
  }
  for (const [rol, katak] of Object.entries(xarita.komissiya)) m.set(katak, komissiyaQatori(rolAzosi(k.komissiya, rol)));
  for (const [rol, katak] of Object.entries(xarita.imzo)) m.set(katak, toza(rolAzosi(k.komissiya, rol)?.fio) || FIO_CHIZIQ);
  const orgRol = variant === 'subpudratchili' ? 'subpudratchi' : 'smo';
  const org = toza(rolAzosi(k.komissiya, orgRol)?.tashkilot) || toza(k.smoNomi);
  if (org) m.set(xarita.tashkilot, tashkilotQavsli(org));
  return { variant, kataklar: m };
}

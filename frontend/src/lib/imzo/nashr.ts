/**
 * lib/imzo/nashr.ts - MANBA QR: tizim chiqargan HAR xlsx eksport (hujjat dvigateli o'tadigan hammasi) QR oladi.
 *
 * MARKAZIY NUQTA: `downloadBlob` (construction-document-control/export/download-helper.ts) - fayl foydalanuvchiga beriladigan yagona yo'l
 * (tizim imzosi ham shu yerda qo'yiladi). Eksport qilganda:
 *   1. kanonik mazmun xeshi hisoblanadi (mazmun.ts) - Excel qayta saqlansa ham o'zgarmaydi;
 *   2. /api/imzo nashr_tayyor: shu mazmun (kompaniya + tur + xesh) avval chiqarilgan bo'lsa MAVJUD token qaytadi (yangi yozuv ochilmaydi);
 *   3. xlsx oxiriga «IMZO» varag'i: QR (`/t/<token>`) - qog'ozda skaner qilinsa Excel nusxa tizimdan ochiladi/yuklanadi;
 *   4. nusxa hali saqlanmagan bo'lsa R2 ga yuklanadi (t2_document_registry, turi 'nashr') va nashrga biriktiriladi.
 * Token faqat birinchi eksportda yechiladi (chaqiruvchi hujjatTokenBilan); QR orqali qayta yuklab olish bepul (hujjat-ol: 'nashr' pullik tur emas).
 * Tarmoq/server xatosida fayl QR siz (faqat tizim imzosi bilan) beriladi - eksport hech qachon to'xtamaydi.
 */
import { unzipSync, zipSync } from 'fflate';
import { hujjatMazmunXeshi, imzoVaraqiBormi, xlsxMi } from './mazmun';
import { imzoVaraqQosh } from './qr-varaq';
import { nashrKompaniyasi } from './nashr-kontekst';
import { turiFaylNomidan } from './turi';

/** QR qaysi YOZUVdan chiqqani: skaner qilinganda shu yozuvning hozirgi holati (bekor, almashtirilgan, o'zgargan) tekshiriladi. */
export type NashrManba = { jadval: 't2_akt' | 't2_aosr' | 't2_forma3' | 't2_sub_akt' | 't2_shartnoma' | 't2_shartnoma_ds' | 't2_smeta_ozgarish' | 't2_naryad' | 't2_sklad_harakat' | 't2_m29_tasdiq'
  | 't2_hr_tatil' | 'hr_qabul' | 'hr_shartnoma' | 'hr_boshash' | 'hr_tabel' | 'hisobot_m29' | 'hisobot_nakopitelniy'
  | 'hisobot_ostatka' | 'hisobot_slichitelniy' | 'bux_sverka' | 'bux_sverka_tomon' | 'hse_kirish' | 'hse_ish_joyi' | 'hr_karta' | 't2_erp_taminot'; id: number };

/** Davr hisoboti (o'z yozuvi yo'q): manba id = egasi (obyekt, tabelda kompaniya) * 1000000 + YYYYMM. Davr noto'g'ri bo'lsa null - fayl bog'lanmasdan chiqadi. */
export function davrManbasi(jadval: 'hisobot_m29' | 'hisobot_nakopitelniy' | 'hr_tabel' | 'hisobot_ostatka' | 'hisobot_slichitelniy' | 'hse_kirish' | 'hse_ish_joyi', egaId: number, davr: string): NashrManba | null {
  const m = /^(20\d\d)-(0[1-9]|1[0-2])/.exec(davr);
  const id = m ? egaId * 1_000_000 + Number(m[1] + m[2]) : NaN;
  return Number.isSafeInteger(egaId) && egaId > 0 && Number.isSafeInteger(id) ? { jadval, id } : null;
}

const ISO_KUN = /^20(\d\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Akt-sverka (bitta daftardagi kontragent): manba id = kontragent * 100000000 + davr oxiri (YYYYMMDD). Kontragent yoki sana noma'lum - null. */
export function sverkaManbasi(kontragentId: number | null | undefined, gacha: string): NashrManba | null {
  const id = ISO_KUN.test(gacha) ? Number(kontragentId) * 100_000_000 + Number(gacha.replaceAll('-', '')) : NaN;
  return Number(kontragentId) > 0 && Number.isSafeInteger(id) ? { jadval: 'bux_sverka', id } : null;
}

/** Ikki kompaniya akt-sverkasi: manba id = (o'z * 100000 + ikkinchi) * 1000000 + davr oxiri (YYMMDD). Sig'masa - null (bog'lanmasdan chiqadi). */
export function sverkaTomonManbasi(kompaniyaId: number, qarshiId: number | null | undefined, gacha: string): NashrManba | null {
  const q = Number(qarshiId);
  if (!ISO_KUN.test(gacha) || !(kompaniyaId > 0) || !(q > 0) || q >= 100_000) return null;
  const id = (kompaniyaId * 100_000 + q) * 1_000_000 + Number(gacha.slice(2).replaceAll('-', ''));
  return Number.isSafeInteger(id) ? { jadval: 'bux_sverka_tomon', id } : null;
}

/** Instruktaj jurnali: faqat butun oy boshidan (bugungacha yoki oy oxirigacha) olingan jurnal kuzatiladi - boshqa davr bog'lanmaydi. */
export function hseJurnalManbasi(hujjat: string, obyektId: number | null, dan: string, gacha: string, bugun: string): NashrManba | null {
  const jadval = hujjat === 'vvodniy_jurnal' ? 'hse_kirish' : hujjat === 'ish_joyi_jurnal' ? 'hse_ish_joyi' : null;
  if (!jadval || obyektId == null || !ISO_KUN.test(dan) || !ISO_KUN.test(gacha) || !dan.endsWith('-01') || gacha.slice(0, 7) !== dan.slice(0, 7)) return null;
  const oyOxiri = new Date(Date.UTC(Number(dan.slice(0, 4)), Number(dan.slice(5, 7)), 0)).getUTCDate();
  return gacha >= bugun || Number(gacha.slice(8)) === oyOxiri ? davrManbasi(jadval, obyektId, dan) : null;
}

export type NashrMeta = { turi?: string; obyektId?: number | null; atama?: string; /** F-2: nashr tokeni shu aktga (va uning joriy versiyasiga) bog'lanadi - QR texnadzor tekshiruv paneliga olib boradi (/tekshiruv/<token>). */ aktId?: number | null; /** Hujjat yozuvi (F-3, АОСР, subpudrat akti). F-2 da aktId yetarli. */ manba?: NashrManba | null; /** Zip paket: ichki yo'l -> shu faylning o'z ma'lumoti. */ fayllar?: Readonly<Record<string, NashrMeta>>; /** Server (Worker) yasashi: faol kompaniya global kontekstdan emas, shu yerdan (bir vaqtda bir necha kompaniya). */ kompaniyaId?: number | null };

const MANBA_TURI: Readonly<Record<NashrManba['jadval'], string>> = { t2_akt: 'f2', t2_aosr: 'aosr', t2_forma3: 'forma3', t2_sub_akt: 'sub_akt', t2_shartnoma: 'shartnoma', t2_shartnoma_ds: 'shartnoma_ds', t2_smeta_ozgarish: 'zamena_akti',
  t2_naryad: 'naryad', t2_sklad_harakat: 'm4', t2_m29_tasdiq: 'spisaniya_akti', t2_hr_tatil: 'kadr_hujjati', hr_qabul: 'kadr_hujjati', hr_shartnoma: 'kadr_hujjati', hr_boshash: 'kadr_hujjati', hr_tabel: 'tabel', hisobot_m29: 'm29', hisobot_nakopitelniy: 'nakopitelniy',
  hisobot_ostatka: 'ostatka', hisobot_slichitelniy: 'slichitelniy', bux_sverka: 'akt_sverki', bux_sverka_tomon: 'akt_sverki', hse_kirish: 'hse_jurnal', hse_ish_joyi: 'hse_jurnal', hr_karta: 'kadr_hujjati', t2_erp_taminot: 'zayavka' };

export type NashrAdapter = {
  tayyor: (b: { kompaniya_id: number; obyekt_id: number | null; turi: string; atama: string; mazmun_xesh: string }) => Promise<{ ok: true; token: string; yangi: boolean; hujjat_id: number | null } | { ok: false }>;
  yukla: (b: { bytes: Uint8Array; nom: string; kompaniyaId: number; obyektId: number | null }) => Promise<number | null>;
  biriktir: (token: string, hujjatId: number) => Promise<boolean>;
  origin: () => string;
  /** Ixtiyoriy: nashr tokenini F-2 (akt, versiya) ga bog'lash. Xato eksportni to'xtatmaydi. */
  bogla?: (token: string, aktId: number) => Promise<boolean>;
  /** Ixtiyoriy: nashrni manba yozuvi va uning shu paytdagi mazmun izi bilan bog'lash. Server yangilanmagan bo'lsa jim o'tadi. */
  manbaBogla?: (token: string, manba: NashrManba) => Promise<boolean>;
};

/** Mazmun (xlsx) uchun nashr tokeni + manbaga bog'lash. xlsx va shu xlsx dan yasalgan PDF uchun BITTA yo'l. Xatoda null. */
export async function nashrTokenOl(xlsx: Uint8Array, filename: string, meta: NashrMeta | undefined, a: NashrAdapter): Promise<{ token: string; xesh: string; hujjatId: number | null } | null> {
  const kompaniyaId = meta?.kompaniyaId ?? nashrKompaniyasi();
  if (!kompaniyaId) return null;
  const manba = meta?.manba ?? (meta?.aktId ? { jadval: 't2_akt' as const, id: meta.aktId } : null);
  const xesh = await hujjatMazmunXeshi(xlsx);
  const atama = (meta?.atama ?? filename.replace(/\.[A-Za-z0-9]+$/, '')).slice(0, 160);
  const r = await a.tayyor({ kompaniya_id: kompaniyaId, obyekt_id: meta?.obyektId ?? null, turi: meta?.turi ?? (manba ? MANBA_TURI[manba.jadval] : turiFaylNomidan(filename)), atama, mazmun_xesh: xesh });
  if (!r.ok) return null;
  // Ikki bog'lash mustaqil: texnadzor paneli (akt versiyasi) va holat tekshiruvi (mazmun izi). Xato eksportni to'xtatmaydi.
  await Promise.all([
    meta?.aktId && a.bogla ? a.bogla(r.token, meta.aktId).catch(() => false) : null,
    manba && a.manbaBogla ? a.manbaBogla(r.token, manba).catch(() => false) : null,
  ]);
  return { token: r.token, xesh, hujjatId: r.hujjat_id };
}

/** Nashr: QR li xlsx baytlarini qaytaradi; qo'llab bo'lmasa (xlsx emas, kontekst yo'q, xato) - null. */
export async function nashrQoy(bytes: Uint8Array, filename: string, meta: NashrMeta | undefined, a: NashrAdapter): Promise<Uint8Array | null> {
  const kompaniyaId = meta?.kompaniyaId ?? nashrKompaniyasi();
  // IMZO varag'i bor fayl (imzolangan nusxa) qayta shtamplanmaydi: imzo qatorlari yo'qolmasin
  if (!kompaniyaId || !/\.(xlsx|xlsm)$/i.test(filename) || !xlsxMi(bytes) || imzoVaraqiBormi(bytes)) return null;
  try {
    const r = await nashrTokenOl(bytes, filename, meta, a);
    if (!r) return null;
    const kop = imzoVaraqQosh(bytes, { imzolar: [], kutilmoqda: [], origin: a.origin(), mazmunXesh: r.xesh, manbaToken: r.token });
    if (!kop) return null;
    if (!r.hujjatId) {
      const id = await a.yukla({ bytes: kop, nom: filename, kompaniyaId, obyektId: meta?.obyektId ?? null }).catch(() => null);
      if (id) await a.biriktir(r.token, id).catch(() => false);
    }
    return kop;
  } catch { return null; }
}

/** Zip paket: ichidagi HAR xlsx o'z nashri (tokeni) va QR ini oladi (paket uchun alohida yozuv yo'q - soddasi). */
export async function nashrQoyZip(bytes: Uint8Array, filename: string, meta: NashrMeta | undefined, a: NashrAdapter): Promise<Uint8Array | null> {
  if (!nashrKompaniyasi() || !/\.zip$/i.test(filename)) return null;
  let f: Record<string, Uint8Array>;
  try { f = unzipSync(bytes); } catch { return null; }
  let ozgardi = false;
  for (const nom of Object.keys(f)) {
    if (!/\.(xlsx|xlsm)$/i.test(nom)) continue;
    const q = await nashrQoy(f[nom], nom.split('/').pop() as string, { ...meta, ...meta?.fayllar?.[nom] }, a);
    if (q) { f[nom] = q; ozgardi = true; }
  }
  return ozgardi ? zipSync(f, { level: 6 }) : null;
}
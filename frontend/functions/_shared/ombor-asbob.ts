/**
 * Asbob va uskunalar yozuvining SHAKLI (/api/ombor-buyruq `asbob_yoz`): faqat ma'lum maydonlar, qat'iy tur bilan bazaga o'tadi.
 * Noma'lum maydon yoki noto'g'ri tur - null (400). Qoidalar (qoldiq, xodim, qiyoslash, storno) bazada: t2_ombor_asbob_yoz_v1.
 */
export const ASBOB_AMALLAR = ['asbob_royxat', 'asbob_kimda', 'asbob_tarix', 'asbob_yoz'] as const;
export type AsbobAmal = (typeof ASBOB_AMALLAR)[number];

type Tekshir = (v: unknown) => boolean;
const id: Tekshir = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const soni: Tekshir = (v) => id(v) && (v as number) <= 1_000_000;
const matn = (n: number): Tekshir => (v) => typeof v === 'string' && v.length <= n;
const biri = (...a: string[]): Tekshir => (v) => typeof v === 'string' && a.includes(v);
/** Haqiqiy kalendar kuni (2026-02-30 emas). */
const sana: Tekshir = (v) => { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; };

const KARTA: Record<string, Tekshir> = {
  nom: matn(200), kategoriya: (v) => typeof v === 'string' && /^asbob_sarf(\.[a-z_]{2,40})?$/.test(v), inv_raqam: matn(60), zavod_raqam: matn(80), birlik: matn(30),
  os_inv_raqam: matn(60), qiyoslash_muddat: (v) => v === '' || sana(v), qiyoslash_hujjat: matn(120), izoh: matn(500),
};
const QATOR: Record<string, Tekshir> = {
  asbob_id: id, soni, obyekt_id: id, sabab: matn(500), izoh: matn(500), holat: biri('yaroqli', 'shikastlangan', 'yoqolgan'), dan: biri('ombor', 'yaroqsiz', 'yoqolgan'), ga: biri('ombor', 'yaroqsiz'),
};
const UMUMIY: Record<string, Tekshir> = { sana, sabab: matn(500), izoh: matn(500), document_id: id };

const HARAKAT: Record<string, { maydon: Record<string, Tekshir>; shart: string[]; qator?: string[] }> = {
  qosh: { maydon: { ...KARTA, hisob_turi: biri('dona', 'soni'), soni, sana }, shart: ['nom', 'hisob_turi'] },
  tahrir: { maydon: { ...KARTA, asbob_id: id, versiya: id, yangi_sklad_id: id }, shart: ['asbob_id', 'versiya'] },
  storno: { maydon: { harakat_id: id, sabab: matn(500) }, shart: ['harakat_id', 'sabab'] },
  berish: { maydon: { ...UMUMIY, kadr_id: id, obyekt_id: id, qaytarish_muddati: sana }, shart: ['kadr_id'], qator: ['izoh'] },
  qaytarish: { maydon: { ...UMUMIY, kadr_id: id }, shart: ['kadr_id'], qator: ['obyekt_id', 'holat', 'sabab', 'izoh'] },
  topshirish: { maydon: { ...UMUMIY, kadr_id: id, ga_kadr_id: id, ga_obyekt_id: id, qaytarish_muddati: sana }, shart: ['kadr_id', 'ga_kadr_id'], qator: ['obyekt_id', 'izoh'] },
  kirim: { maydon: UMUMIY, shart: [], qator: ['izoh'] },
  shikast: { maydon: UMUMIY, shart: [], qator: ['sabab', 'izoh'] },
  yoqotish: { maydon: UMUMIY, shart: [], qator: ['sabab', 'izoh'] },
  topildi: { maydon: UMUMIY, shart: [], qator: ['izoh'] },
  tamirga: { maydon: UMUMIY, shart: [], qator: ['dan', 'sabab', 'izoh'] },
  tamirdan: { maydon: UMUMIY, shart: [], qator: ['ga', 'izoh'] },
  chiqarish: { maydon: UMUMIY, shart: [], qator: ['dan', 'sabab', 'izoh'] },
};

const obyektmi = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** null/undefined maydon tashlab ketiladi; ruxsat etilmagan nom yoki tur - rad. */
function tozala(v: unknown, qoida: Record<string, Tekshir>, shart: readonly string[]): Record<string, unknown> | null {
  if (!obyektmi(v)) return null;
  const chiq: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (x == null) continue;
    if (!Object.hasOwn(qoida, k) || !qoida[k](x)) return null;
    chiq[k] = x;
  }
  return shart.every((k) => k in chiq) ? chiq : null;
}

export function asbobYozuv(harakat: unknown, yuk: unknown): { amal: string; yuk: Record<string, unknown> } | null {
  if (typeof harakat !== 'string' || !Object.hasOwn(HARAKAT, harakat) || !obyektmi(yuk)) return null;
  const q = HARAKAT[harakat];
  const { qatorlar, ...bosh } = yuk;
  const toza = tozala(bosh, q.maydon, q.shart);
  if (!toza) return null;
  if (!q.qator) return qatorlar === undefined ? { amal: harakat, yuk: toza } : null;
  if (!Array.isArray(qatorlar) || !qatorlar.length || qatorlar.length > 200) return null;
  const ruxsat = Object.fromEntries(['asbob_id', 'soni', ...q.qator].map((k) => [k, QATOR[k]]));
  const satrlar = qatorlar.map((x) => tozala(x, ruxsat, ['asbob_id']));
  return satrlar.some((x) => !x) ? null : { amal: harakat, yuk: { ...toza, qatorlar: satrlar } };
}

const FILTR: Record<string, Tekshir> = {
  qidir: matn(120), kategoriya: KARTA.kategoriya, joy: biri('ombor', 'kadr', 'yaroqsiz', 'tamir', 'yoqolgan', 'chiqarilgan'), belgi: biri('kechikkan', 'qiyoslash', 'yopiq_ombor'),
};
/** Filtr: noma'lum qiymat jimgina tashlanadi (ro'yxat ochilaveradi). */
export const asbobFiltr = (v: unknown): Record<string, unknown> => (obyektmi(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== '' && Object.hasOwn(FILTR, k) && FILTR[k](x))) : {});

/**
 * Texnika: TO (texnik xizmat) muddati va ta'mir jurnali — tur, chegara tekshiruvi, sof mantiq. Pul yo'q.
 * Muddat hisobi SQL `_t2_tr_to_muddat_v1` bilan BIR XIL (umumiy namunalar: muddat-namunalar.json, ikki tomonda test). Ro'yxatdagi holat serverdan olinadi;
 * `toMuddati` faqat hali saqlanmagan qiymatni oldindan ko'rsatish uchun. Oraliq va «yaqin» chegarasini foydalanuvchi kiritadi: tizim me'yor taklif qilmaydi.
 */
export type ToHolat = 'otgan' | 'yaqin' | 'nomalum' | 'vaqtida';
export type ToMezonTuri = 'km' | 'soat' | 'kun';
export type ToSabab = 'oxirgi_yoq' | 'korsatkich_yoq' | 'hisoblagich_kichik';
export type ToMezon = { tur: ToMezonTuri; /** km/soat — son, kun — sana. */ keyingi: number | string | null; /** Manfiy — shuncha o'tib ketgan. null — hisoblab bo'lmaydi. */ qoldi: number | null; holat: ToHolat; sabab: ToSabab | null; chegara_yoq: boolean };
export type ToMuddat = { holat: ToHolat; mezonlar: ToMezon[] };
export type ToInterval = { interval_km: number | null; interval_soat: number | null; interval_kun: number | null; yaqin_km: number | null; yaqin_soat: number | null; yaqin_kun: number | null };
export type ToOxirgi = { sana: string; km: number | null; motosoat: number | null };
export type ToQoida = ToInterval & { id: number; mashina_id: number; nom: string; izoh: string | null; versiya: number; oxirgi: (ToOxirgi & { id: number; boshlangich: boolean }) | null; muddat: ToMuddat };
/** yopiq — ta'mir odamga biriktirilmagan obyektda: server faqat kunlarni beradi, tavsif/ism/obyekt null. */
export type OchiqTamir = { id: number; buzilgan_sana: string; tavsif: string | null; holat: TamirHolat; toxtagan_dan: string | null; obyekt: string | null; yopiq: boolean };
export type TamirHolat = 'xabar' | 'tamirda' | 'tugadi' | 'bekor';
export type ParkMashina = {
  id: number; nomi: string; davlat_raqami: string | null; turi: string | null; tur_kod: string | null; egalik: string | null; holat: 'faol' | 'remontda' | 'nofaol'; texnika_id: number | null; versiya: number;
  km: number | null; km_sana: string | null; km_manba: 'karta' | 'reys' | null; motosoat: number | null; soat_sana: string | null; soat_manba: 'karta' | 'reys' | null; qoidalar: ToQoida[]; ochiq: OchiqTamir[];
};
export type TamirQism = { id: number; harakat_id: number | null; sana: string | null; nomi: string | null; birligi: string | null; miqdor: number | null; qaytgan: number | null; ombor: string | null; /** Ombor yozuvi o'chirilgan. */ yoq: boolean; /** Ombor uni teskari qilgan yoki to'liq qaytarib olgan. */ bekor: boolean; /** Ombor yozuvini ko'rishga ruxsat yo'q yoki u boshqa (yopiq) obyektniki: faqat borligi keladi. */ yopiq?: boolean };
export type Tamir = {
  id: number; mashina_id: number; obyekt_id: number | null; obyekt: string | null; prostoy_id: number | null; prostoy: { id: number; sana: string; soat: number; holat: string } | null; buzilgan_sana: string; xabar_bergan: string | null; tavsif: string | null; yopiq: boolean;
  km: number | null; motosoat: number | null; toxtagan_dan: string | null; toxtagan_gacha: string | null; toxtagan_kun: number | null; nima_qilindi: string | null; bajaruvchi_turi: 'oz' | 'tashqi' | null; bajaruvchi: string | null;
  tugagan_sana: string | null; holat: TamirHolat; bekor_sabab: string | null; versiya: number; qismlar: TamirQism[];
};
export type ToYozuv = { id: number; qoida_id: number; nom: string; sana: string; km: number | null; motosoat: number | null; boshlangich: boolean; bajaruvchi: string | null; izoh: string | null; holat: 'amalda' | 'bekor'; bekor_sabab: string | null };
export type HisoblagichQaydi = { id: number; sana: string; km: number | null; motosoat: number | null; eski_km: number | null; eski_motosoat: number | null; /** Shu qayddan keyingi karta qiymati; km dan farq qilsa — qayd kartani o'zgartirmagan. */ karta_km?: number | null; karta_motosoat?: number | null; izoh: string | null };
export type MashinaKartasi = { bugun: string; mashina: ParkMashina; tamirlar: Tamir[]; tamirlar_jami: number; yozuvlar: ToYozuv[]; yozuvlar_jami: number; hisoblagich: HisoblagichQaydi[] };
export type Bandlik = { tamir_id: number; mashina_id: number; nomi: string; davlat_raqami: string | null; obyekt_id: number | null; dan: string; gacha: string | null; ochiq: boolean };
export type OmborChiqim = { id: number; sana: string; nomi: string; birligi: string | null; miqdor: number; qaytgan: number; kimga: string | null; izoh: string | null; ombor: string | null; obyekt: string | null };
export type TexnikaProstoy = { id: number; sana: string; soat: number; obyekt_id: number; obyekt: string; izoh: string | null };

const KUN_MS = 86_400_000;
const SANA = /^\d{4}-\d{2}-\d{2}$/;
/** Sana (YYYY-MM-DD) + n kun; kalendar bo'yicha, oy va kabisa yil chegarasi bilan. */
export const kunQosh = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * KUN_MS).toISOString().slice(0, 10);
export const kunFarqi = (dan: string, gacha: string): number => Math.round((Date.parse(`${gacha}T00:00:00Z`) - Date.parse(`${dan}T00:00:00Z`)) / KUN_MS);
/** O'nlik kasr qoldig'i (0.1 aniqlikdagi hisoblagich): 0.30000000000000004 chiqmasin. */
const aniq = (n: number) => Math.round(n * 1000) / 1000;

function mezon(tur: 'km' | 'soat', interval: number, yaqin: number | null, oxirgi: number | null, hozir: number | null): ToMezon {
  const keyingi = oxirgi == null ? null : aniq(oxirgi + interval);
  const sabab: ToSabab | null = oxirgi == null ? 'oxirgi_yoq' : hozir == null ? 'korsatkich_yoq' : hozir < oxirgi ? 'hisoblagich_kichik' : null;
  const qoldi = sabab || keyingi == null || hozir == null ? null : aniq(keyingi - hozir);
  return { tur, keyingi, qoldi, holat: qoldi == null ? 'nomalum' : holatOl(qoldi, yaqin), sabab, chegara_yoq: yaqin == null };
}
/** 0 qoldi — aynan yetdi: chegara qo'yilmagan bo'lsa ham «yaqin». Chegara yo'q bo'lsa «yaqin» taxmin qilinmaydi. */
const holatOl = (qoldi: number, yaqin: number | null): ToHolat => (qoldi < 0 ? 'otgan' : qoldi === 0 || (yaqin != null && qoldi <= yaqin) ? 'yaqin' : 'vaqtida');

/** Qoida holati: eng og'iri (otgan > yaqin > nomalum > vaqtida) — bitta mezon noma'lum bo'lsa «vaqtida» deyilmaydi. */
export function toMuddati(i: ToInterval, oxirgi: ToOxirgi | null, hozir: { km: number | null; motosoat: number | null }, bugun: string): ToMuddat {
  const mezonlar: ToMezon[] = [];
  if (i.interval_km != null) mezonlar.push(mezon('km', i.interval_km, i.yaqin_km, oxirgi?.km ?? null, hozir.km));
  if (i.interval_soat != null) mezonlar.push(mezon('soat', i.interval_soat, i.yaqin_soat, oxirgi?.motosoat ?? null, hozir.motosoat));
  if (i.interval_kun != null) {
    const keyingi = oxirgi ? kunQosh(oxirgi.sana, i.interval_kun) : null;
    const sabab: ToSabab | null = !oxirgi ? 'oxirgi_yoq' : oxirgi.sana > bugun ? 'hisoblagich_kichik' : null;
    const qoldi = sabab || !keyingi ? null : kunFarqi(bugun, keyingi);
    mezonlar.push({ tur: 'kun', keyingi, qoldi, holat: qoldi == null ? 'nomalum' : holatOl(qoldi, i.yaqin_kun), sabab, chegara_yoq: i.yaqin_kun == null });
  }
  const bor = (h: ToHolat) => mezonlar.some((m) => m.holat === h);
  return { holat: bor('otgan') ? 'otgan' : bor('yaqin') ? 'yaqin' : bor('nomalum') || !mezonlar.length ? 'nomalum' : 'vaqtida', mezonlar };
}

const TARTIB: Record<ToHolat, number> = { otgan: 0, yaqin: 1, nomalum: 2, vaqtida: 3 };
export type Navbat = { mashina: ParkMashina; qoida: ToQoida };
/** Oraliqning qancha qismi qolgan (manfiy — o'tgan): km, soat va kunni bitta navbatda solishtirish uchun. */
const ulush = (q: ToQoida): number => {
  const l = q.muddat.mezonlar.flatMap((m) => { const i = m.tur === 'km' ? q.interval_km : m.tur === 'soat' ? q.interval_soat : q.interval_kun; return m.qoldi == null || !i ? [] : [m.qoldi / i]; });
  return l.length ? Math.min(...l) : Number.POSITIVE_INFINITY;
};
/** TO navbati: o'tgan, yaqin, noma'lum, vaqtida; ichida — eng kam qolgani tepada. Ishlatilmaydigan (nofaol) mashina navbatga kirmaydi. */
export function toNavbati(park: readonly ParkMashina[]): Navbat[] {
  return park.filter((m) => m.holat !== 'nofaol').flatMap((mashina) => mashina.qoidalar.map((qoida) => ({ mashina, qoida })))
    .sort((a, b) => TARTIB[a.qoida.muddat.holat] - TARTIB[b.qoida.muddat.holat] || ulushFarqi(ulush(a.qoida), ulush(b.qoida)) || a.mashina.nomi.localeCompare(b.mashina.nomi) || a.qoida.id - b.qoida.id);
}
const ulushFarqi = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);

export type ParkXulosa = Record<ToHolat, number> & { tamirda: number; toxtagan: number; qoidasiz: number };
export function parkXulosasi(park: readonly ParkMashina[]): ParkXulosa {
  const x: ParkXulosa = { otgan: 0, yaqin: 0, nomalum: 0, vaqtida: 0, tamirda: 0, toxtagan: 0, qoidasiz: 0 };
  for (const n of toNavbati(park)) x[n.qoida.muddat.holat] += 1;
  for (const m of park) {
    if (m.ochiq.length) x.tamirda += 1;
    if (m.ochiq.some((t) => t.toxtagan_dan)) x.toxtagan += 1;
    if (m.holat !== 'nofaol' && !m.qoidalar.length) x.qoidasiz += 1;
  }
  return x;
}

/** Ishlamagan kunlar: ikkala chekka kun ham kiradi; ochiq ta'mirda bugungacha. To'xtamagan yoki bekor — null (0 emas). */
export function toxtaganKun(t: Pick<Tamir, 'toxtagan_dan' | 'toxtagan_gacha' | 'holat'>, bugun: string): number | null {
  if (!t.toxtagan_dan || t.holat === 'bekor') return null;
  return Math.max(1, kunFarqi(t.toxtagan_dan, t.toxtagan_gacha ?? bugun) + 1);
}
/** Shu kuni mashina ishdan chiqqan deb yozilganmi. */
export const bandmi = (b: Pick<Bandlik, 'dan' | 'gacha'>, sana: string): boolean => b.dan <= sana && (b.gacha == null || b.gacha >= sana);
/** Obyekt jurnali uchun: shu obyektga tegishli yoki shu davrda obyektda ishlagan, hozir ishdan chiqqan mashinalar. */
export const obyektdaToxtagan = (l: readonly Bandlik[], obyektId: number, jurnalMashinalari: ReadonlySet<number>, sana: string): Bandlik[] =>
  l.filter((b) => bandmi(b, sana) && (b.obyekt_id === obyektId || jurnalMashinalari.has(b.mashina_id)));

/** Qismdan haqiqatda ketgani: ombor chiqimi − omborga qaytgani. Yozuv yo'q yoki bekor — null (noma'lum). */
export const qismMiqdori = (q: Pick<TamirQism, 'miqdor' | 'qaytgan' | 'yoq' | 'bekor' | 'yopiq'>): number | null => (q.yopiq || q.yoq || q.bekor || q.miqdor == null ? null : aniq(q.miqdor - (q.qaytgan ?? 0)));

/** Kiritilgan matn -> son: bo'sh — null (noma'lum), noto'g'ri yoki manfiy — undefined. Vergul ham qabul. */
export function sonKirit(v: string): number | null | undefined {
  const s = v.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!s) return null;
  return /^\d{1,11}(\.\d)?$/.test(s) ? Number(s) : undefined;
}

/* ───── Chegara: server javobi ───── */
const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const HOLATLAR: ReadonlySet<unknown> = new Set(['otgan', 'yaqin', 'nomalum', 'vaqtida']);
function qoidaOqi(x: unknown): ToQoida | null {
  if (!obyektmi(x) || son(x.id) == null || typeof x.nom !== 'string' || !obyektmi(x.muddat) || !HOLATLAR.has(x.muddat.holat) || !Array.isArray(x.muddat.mezonlar) || !x.muddat.mezonlar.every(obyektmi)) return null;
  const o = obyektmi(x.oxirgi) && typeof x.oxirgi.sana === 'string' ? x.oxirgi : null;
  return { ...(x as unknown as ToQoida), interval_km: son(x.interval_km), interval_soat: son(x.interval_soat), interval_kun: son(x.interval_kun), yaqin_km: son(x.yaqin_km), yaqin_soat: son(x.yaqin_soat), yaqin_kun: son(x.yaqin_kun),
    oxirgi: o ? { id: Number(o.id), sana: String(o.sana), km: son(o.km), motosoat: son(o.motosoat), boshlangich: o.boshlangich === true } : null };
}
/** Bitta qator buzuq bo'lsa ham null: qisman ro'yxat «hammasi joyida» degan xato xulosa beradi. */
export function mashinaOqi(x: unknown): ParkMashina | null {
  if (!obyektmi(x) || son(x.id) == null || typeof x.nomi !== 'string' || !Array.isArray(x.qoidalar) || !Array.isArray(x.ochiq) || !x.ochiq.every(obyektmi)) return null;
  const qoidalar = x.qoidalar.map(qoidaOqi);
  if (qoidalar.some((q) => !q)) return null;
  return { ...(x as unknown as ParkMashina), km: son(x.km), motosoat: son(x.motosoat), qoidalar: qoidalar as ToQoida[] };
}
export function parkOqi(x: unknown): ParkMashina[] | null {
  if (!Array.isArray(x)) return null;
  const l = x.map(mashinaOqi);
  return l.some((m) => !m) ? null : (l as ParkMashina[]);
}
export const sanami = (x: unknown): x is string => typeof x === 'string' && SANA.test(x);

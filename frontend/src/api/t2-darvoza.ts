/**
 * Darvoza (qorovul jurnali) va oddiy ishchi ekrani — gateway mijozi: `/api/darvoza`, `/api/darvoza-foto`.
 * Actor sessiyadan. Server: 20270220100000_t2_darvoza_v1, 20270303201000_t2_darvoza_sozlama_qabul_v1. Har javob shu yerda tekshiriladi: kutilgan ro'yxat o'rnida boshqa narsa kelsa — oddiy xato.
 */
import { yangiOperationId } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';
import type { AylanmaSozlama, ChiqishHujjat, DarvozaHolat, DarvozaKirgan, DarvozaObyekt, DvYozuv, Ichkarida, IshchiMen, IshchiXabarlari, KunXabari, Kutilgan, YozuvTuri } from '../lib/darvoza/tur';
import { KUN_XABAR_HOLATLARI, XAVF_HOLATLARI, YOZUV_TURLARI } from '../lib/darvoza/tur';

export type DvNatija<T> = { ok: true; natija: T } | { ok: false; code: string };
type So = Record<string, unknown>;

/* Zaif internetda so'rov osilib qolsa navbat ham, ekran ham turib qolardi. Uzish xavfsiz: har yozuv operation_id bilan (takror = bitta natija). */
const SORO_MS = 30_000; const FOTO_MS = 90_000;
/** Server soati minus telefon soati (ms); hali o'lchanmagan bo'lsa 0. Yozuv vaqtini shlyuz o'zi tuzatadi, bu faqat ekran uchun. */
let soatFarqi = 0;
export const serverSoatFarqi = (): number => soatFarqi;

async function chaqir(amal: string, kompaniyaId: number, qolgan: So = {}): Promise<DvNatija<So>> {
  try {
    const r = await vaqtliOqish('/api/darvoza', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ amal, kompaniya_id: kompaniyaId, telefon_vaqt: new Date().toISOString(), ...qolgan }) }, SORO_MS);
    const j = await r.json().catch(() => null) as { ok?: boolean; natija?: unknown; code?: string; server_vaqt?: unknown } | null;
    if (typeof j?.server_vaqt === 'number') { const f = j.server_vaqt - Date.now(); soatFarqi = Math.abs(f) > 2 * 60_000 ? f : 0; }
    if (!j || j.ok !== true) return { ok: false, code: typeof j?.code === 'string' ? j.code : `HTTP_${r.status}` };
    const n = j.natija;
    if (!n || typeof n !== 'object' || Array.isArray(n)) return { ok: false, code: 'JAVOB_NOTOGRI' };
    const x = n as So;
    return x.ok === true ? { ok: true, natija: x } : { ok: false, code: typeof x.code === 'string' ? x.code : 'JAVOB_NOTOGRI' };
  } catch { return { ok: false, code: 'NETWORK' }; }
}

const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
class Notogri extends Error {}
const daqiqa = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1440 ? v : null);
/** Tushunarsiz sozlama butun ekranni yopib qo'ymasin: avvalgi qoida ishlaydi (null). */
const aylanmaOl = (v: unknown): DarvozaHolat['aylanma'] => {
  if (!v || typeof v !== 'object') return null;
  const x = v as So; const boshi = daqiqa(x.boshi); const oxiri = daqiqa(x.oxiri); const oraliq = daqiqa(x.oraliq);
  return typeof x.faol === 'boolean' && boshi != null && oxiri != null && oraliq ? { faol: x.faol, boshi, oxiri, oraliq, kim: matn(x.kim) } : null;
};
const royxat = <T,>(v: unknown, f: (x: So) => T): T[] => {
  if (!Array.isArray(v)) throw new Notogri();
  return v.map((x) => { if (!x || typeof x !== 'object') throw new Notogri(); return f(x as So); });
};
const shart = <T,>(v: T | null): T => { if (v == null) throw new Notogri(); return v; };
const YOZUV_TUR_TOPLAM = new Set<string>(YOZUV_TURLARI);

/** Sof tekshiruvchi (testda to'g'ridan-to'g'ri chaqiriladi). Noto'g'ri shaklda — null. */
export function darvozaTekshir(x: So): { t: 'royxat'; obyektlar: DarvozaObyekt[]; huquq: DarvozaHolat['huquq'] } | { t: 'obyekt'; holat: DarvozaHolat } | null {
  try {
    const hq = x.huquq as So | undefined;
    if (!hq || typeof hq !== 'object') return null;
    const huquq = { yoz: hq.yoz === true, ruxsat: hq.ruxsat === true, biriktir: hq.biriktir === true, kor: hq.kor === true };
    if ('obyektlar' in x) {
      return { t: 'royxat', huquq, obyektlar: royxat(x.obyektlar, (o) => ({ id: shart(son(o.id)), nom: shart(matn(o.nom)), loyiha: matn(o.loyiha), xavf: son(o.xavf), ichkarida: son(o.ichkarida), oxirgi: matn(o.oxirgi), qorovulSoni: son(o.qorovul_soni) })) };
    }
    const o = x.obyekt as So | undefined; const sq = (x.sanoq ?? {}) as So;
    if (!o || typeof o !== 'object') return null;
    return { t: 'obyekt', holat: {
      huquq, aylanma: aylanmaOl(x.aylanma), kun: shart(matn(x.kun)), bugun: shart(matn(x.bugun)),
      obyekt: { id: shart(son(o.id)), nom: shart(matn(o.nom)), loyiha: matn(o.loyiha), shartnoma: matn(o.shartnoma) },
      kutilayotgan: royxat(x.kutilayotgan, (k): Kutilgan => ({ manbaTur: shart(matn(k.manba_tur)) as Kutilgan['manbaTur'], manbaId: shart(son(k.manba_id)), tur: k.tur === 'mehmon' ? 'mehmon' : 'mashina', nom: matn(k.nom), qayerdan: matn(k.qayerdan), raqam: matn(k.raqam), yolda: k.yolda === true, sana: matn(k.sana), keldiSoni: son(k.keldi_soni) ?? 0 })),
      chiqish: royxat(x.chiqish, (c): ChiqishHujjat => ({ manbaTur: shart(matn(c.manba_tur)) as ChiqishHujjat['manbaTur'], manbaId: shart(son(c.manba_id)), nom: matn(c.nom), kim: matn(c.kim), raqam: matn(c.raqam), amalGacha: matn(c.amal_gacha), bergan: matn(c.bergan) })),
      ichkarida: royxat(x.ichkarida, (i): Ichkarida => ({ operationId: shart(matn(i.operation_id)), tur: i.tur === 'mehmon_kirdi' ? 'mehmon_kirdi' : 'mashina_kirdi', raqam: matn(i.raqam), ism: matn(i.ism), matn: matn(i.matn), vaqt: shart(matn(i.vaqt)) })),
      sanoq: { tabel: son(sq.tabel), soni: son(sq.soni), vaqt: matn(sq.vaqt) },
      aylanmalar: Array.isArray(x.aylanmalar) ? x.aylanmalar.filter((v): v is string => typeof v === 'string') : (() => { throw new Notogri(); })(),
      yozuvlar: royxat(x.yozuvlar, (y): DvYozuv => { const tur = shart(matn(y.tur)); if (!YOZUV_TUR_TOPLAM.has(tur)) throw new Notogri(); return { id: shart(son(y.id)), operationId: shart(matn(y.operation_id)), tur: tur as YozuvTuri, vaqt: shart(matn(y.vaqt)), yaratildi: matn(y.yaratildi), raqam: matn(y.raqam), ism: matn(y.ism), soni: son(y.soni), matn: matn(y.matn), manbaTur: matn(y.manba_tur), foto: y.foto === true, kim: matn(y.kim), meniki: y.meniki === true, bogOperationId: matn(y.bog_operation_id), tuzatildi: matn(y.tuzatildi) }; }),
      qorovullar: x.qorovullar == null ? null : royxat(x.qorovullar, (q) => ({ id: shart(son(q.id)), ism: matn(q.ism), bor: q.bor === true })),
    } };
  } catch { return null; }
}

export async function darvozaOl(kompaniyaId: number, obyektId: number | null, kun?: string | null): Promise<DvNatija<NonNullable<ReturnType<typeof darvozaTekshir>>>> {
  const r = await chaqir('holat', kompaniyaId, { ...(obyektId != null ? { obyekt_id: obyektId } : {}), data: kun ? { kun } : {} });
  if (!r.ok) return r;
  const n = darvozaTekshir(r.natija);
  return n ? { ok: true, natija: n } : { ok: false, code: 'JAVOB_NOTOGRI' };
}

export const darvozaYoz = (kompaniyaId: number, obyektId: number, operationId: string, data: So) => chaqir('yoz', kompaniyaId, { obyekt_id: obyektId, operation_id: operationId, data });
export const propuskBer = (kompaniyaId: number, obyektId: number, d: { tur: 'material' | 'mehmon' | 'mashina'; matn: string; ism?: string; raqam?: string; kun?: number }, operationId = yangiOperationId()) =>
  chaqir('propusk', kompaniyaId, { obyekt_id: obyektId, operation_id: operationId, data: d });
export const propuskBekor = (kompaniyaId: number, obyektId: number, id: number, operationId = yangiOperationId()) =>
  chaqir('propusk', kompaniyaId, { obyekt_id: obyektId, operation_id: operationId, data: { bekor_id: id } });
export const qorovulBiriktir = (kompaniyaId: number, obyektId: number, foydalanuvchiId: number, bor: boolean, operationId = yangiOperationId()) =>
  chaqir('biriktir', kompaniyaId, { obyekt_id: obyektId, operation_id: operationId, data: { foydalanuvchi_id: foydalanuvchiId, bor } });

export const aylanmaSozla = (kompaniyaId: number, obyektId: number, d: AylanmaSozlama, operationId = yangiOperationId()) =>
  chaqir('sozlama', kompaniyaId, { obyekt_id: obyektId, operation_id: operationId, data: { ...d } });

const HOLATLAR = new Set<string>(['kutmoqda', 'qabul_qilindi', 'chiqib_ketdi', 'kochirish']);
/** Darvozadan kirgan, qabul kutayotgan mashinalar (sof tekshiruvchi; noto'g'ri shaklda — null). */
export function kirganlarTekshir(x: So): DarvozaKirgan[] | null {
  try {
    return royxat(x.kirganlar, (k): DarvozaKirgan => {
      const holat = shart(matn(k.holat)); if (!HOLATLAR.has(holat)) throw new Notogri();
      const b = k.buyurtma as So | null | undefined; const xr = k.xarid as So | null | undefined;
      return { id: shart(son(k.id)), operationId: shart(matn(k.operation_id)), obyektId: shart(son(k.obyekt_id)), obyekt: shart(matn(k.obyekt)), vaqt: shart(matn(k.vaqt)), raqam: matn(k.raqam), matn: matn(k.matn),
        foto: k.foto === true, kim: matn(k.kim), manbaTur: matn(k.manba_tur), holat: holat as DarvozaKirgan['holat'], chiqdi: matn(k.chiqdi), qabulSoni: son(k.qabul_soni) ?? 0, keyingiOp: matn(k.keyingi_op), yetkazuvchi: matn(k.yetkazuvchi),
        buyurtma: b ? { id: shart(son(b.id)), holat: shart(matn(b.holat)) } : null,
        xarid: xr ? { id: shart(son(xr.id)), zayavkaId: shart(son(xr.zayavka_id)), nomi: shart(matn(xr.nomi)), birligi: matn(xr.birligi) ?? '', miqdor: shart(son(xr.miqdor)), yetkazuvchi: matn(xr.yetkazuvchi) ?? '' } : null,
        qatorlar: royxat(k.qatorlar, (q) => ({ nom: shart(matn(q.nom)), birlik: matn(q.birlik), miqdor: son(q.miqdor) })) };
    });
  } catch { return null; }
}
/** Faqat o'qiydi. Obyekt berilmasa — odam ko'ra oladigan hamma obyektning mashinalari. */
export async function darvozaKirganlarOl(kompaniyaId: number, obyektId: number | null): Promise<DvNatija<DarvozaKirgan[]>> {
  const r = await chaqir('qabul', kompaniyaId, { ...(obyektId != null ? { obyekt_id: obyektId } : {}), data: {} });
  if (!r.ok) return r;
  const n = kirganlarTekshir(r.natija);
  return n ? { ok: true, natija: n } : { ok: false, code: 'JAVOB_NOTOGRI' };
}

/** Rasm -> yopiq ombor. operationId bir xil bo'lsa qayta yuborish xavfsiz (o'sha kalit ustiga yoziladi). */
export async function fotoYukla(kompaniyaId: number, blob: Blob, operationId: string): Promise<{ ok: true; r2Kalit: string; sha256: string } | { ok: false; code: string }> {
  try {
    const f = new FormData();
    f.append('fayl', new File([blob], 'foto', { type: blob.type || 'image/jpeg' }));
    f.append('operation_id', operationId);
    const r = await vaqtliOqish(`/api/darvoza-foto?kompaniya_id=${kompaniyaId}`, { method: 'POST', body: f, credentials: 'same-origin' }, FOTO_MS);
    const j = await r.json().catch(() => null) as { ok?: boolean; r2_kalit?: unknown; sha256?: unknown; code?: string } | null;
    if (!j?.ok || typeof j.r2_kalit !== 'string' || typeof j.sha256 !== 'string') return { ok: false, code: j?.code ?? `HTTP_${r.status}` };
    return { ok: true, r2Kalit: j.r2_kalit, sha256: j.sha256 };
  } catch { return { ok: false, code: 'NETWORK' }; }
}
export const fotoManzili = (kompaniyaId: number, yozuvId: number) => `/api/darvoza-foto?kompaniya_id=${kompaniyaId}&id=${yozuvId}`;

/** Oddiy ishchining o'z ma'lumoti. */
export function ishchiMenTekshir(x: So): IshchiMen | null {
  try {
    const ins = x.instruktaj as So | null | undefined;
    const tabel = x.tabel && typeof x.tabel === 'object' && !Array.isArray(x.tabel) ? Object.fromEntries(Object.entries(x.tabel as So).filter((e): e is [string, string] => typeof e[1] === 'string')) : null;
    return {
      bugun: shart(matn(x.bugun)), ism: shart(matn(x.ism)), lavozim: matn(x.lavozim),
      obyektlar: royxat(x.obyektlar, (o) => ({ id: shart(son(o.id)), nom: shart(matn(o.nom)) })),
      tabel, davomat: x.davomat == null ? null : royxat(x.davomat, (d) => ({ kun: shart(son(d.kun)), soat: son(d.soat), sabab: matn(d.sabab) })),
      instruktaj: ins ? { sana: shart(matn(ins.sana)), tur: matn(ins.tur), keyingi: matn(ins.keyingi) } : null,
      siz: royxat(x.siz, (s) => ({ kod: matn(s.kod), nom: matn(s.nom), berildi: matn(s.berildi), keyingi: matn(s.keyingi) })),
      guvohnomalar: royxat(x.guvohnomalar, (g) => ({ tur: shart(matn(g.tur)), amalGacha: matn(g.amal_gacha) })),
    };
  } catch { return null; }
}
export async function ishchiMenOl(kompaniyaId: number): Promise<DvNatija<IshchiMen>> {
  const r = await chaqir('men', kompaniyaId, { data: {} });
  if (!r.ok) return r;
  const n = ishchiMenTekshir(r.natija);
  return n ? { ok: true, natija: n } : { ok: false, code: 'JAVOB_NOTOGRI' };
}

/* ───── Ishchining xabarlari (20270303204000): xavf xabari ko'rildimi, «bu kun noto'g'ri» ───── */
const birida = <T extends string>(v: unknown, r: readonly T[]): T => { const x = shart(matn(v)) as T; if (!r.includes(x)) throw new Notogri(); return x; };
export function xabarlarimTekshir(x: So): IshchiXabarlari | null {
  try {
    return {
      xavf: royxat(x.xavf, (y) => ({ operationId: shart(matn(y.operation_id)), vaqt: shart(matn(y.vaqt)), matn: matn(y.matn) ?? '', obyekt: matn(y.obyekt), holat: birida(y.holat, XAVF_HOLATLARI), kim: matn(y.kim), izoh: matn(y.izoh) })),
      kunlar: royxat(x.kunlar, (k) => ({ operationId: shart(matn(k.operation_id)), sana: shart(matn(k.sana)), matn: matn(k.matn) ?? '', holat: birida(k.holat, KUN_XABAR_HOLATLARI), javob: matn(k.javob), kim: matn(k.kim) })),
    };
  } catch { return null; }
}
export async function xabarlarimOl(kompaniyaId: number): Promise<DvNatija<IshchiXabarlari>> {
  const r = await chaqir('xabarlarim', kompaniyaId, { data: {} });
  if (!r.ok) return r;
  const n = xabarlarimTekshir(r.natija);
  return n ? { ok: true, natija: n } : { ok: false, code: 'JAVOB_NOTOGRI' };
}
/** Tabelni o'zgartirmaydi: tabel yurituvchiga (prorab, brigadir, kadr) xabar. Kim haqida - server sessiyadan oladi. */
export const kunXatoYoz = (kompaniyaId: number, operationId: string, d: { sana: string; matn: string }) => chaqir('kun_xato', kompaniyaId, { operation_id: operationId, data: d });

export async function kunXabarlariOl(kompaniyaId: number, obyektId: number | null): Promise<DvNatija<KunXabari[]>> {
  const r = await chaqir('kun_xabarlar', kompaniyaId, { ...(obyektId != null ? { obyekt_id: obyektId } : {}), data: {} });
  if (!r.ok) return r;
  try {
    return { ok: true, natija: royxat(r.natija.qatorlar, (k) => ({ id: shart(son(k.id)), kadrId: shart(son(k.kadr_id)), ism: matn(k.ism), sana: shart(matn(k.sana)), matn: matn(k.matn) ?? '', soat: son(k.soat), belgi: matn(k.belgi) })) };
  } catch { return { ok: false, code: 'JAVOB_NOTOGRI' }; }
}
export const kunXabarYop = (kompaniyaId: number, id: number, holat: 'tuzatildi' | 'togri', javob: string | null, operationId = yangiOperationId()) =>
  chaqir('kun_xabar_yop', kompaniyaId, { operation_id: operationId, data: { id, holat, ...(javob ? { javob } : {}) } });

/** Kod -> odam tilidagi sabab (t() kaliti). */
const XATO: Readonly<Record<string, string>> = {
  NETWORK: 'Internet yo‘q. Aloqa tiklangach qayta urinib ko‘ring.',
  SERVER_YANGILANMAGAN: 'Bu bo‘lim serverda hali yoqilmagan. Yozganlaringiz telefonda saqlanadi.',
  AUTH_REQUIRED: 'Qayta kirish kerak: seans tugagan.',
  PERMISSION_DENIED: 'Bu ish uchun ruxsatingiz yo‘q.',
  OBYEKT_DOIRA: 'Bu obyekt sizga biriktirilmagan.',
  RAQAM_INVALID: 'Mashina raqamini tekshiring.', RAQAM_KERAK: 'Mashina raqamini yozing yoki rasmga oling.',
  ISM_KERAK: 'Ismini yozing.', SONI_KERAK: 'Nechta odam borligini kiriting.', MATN_KERAK: 'Nima bo‘lganini yozing.', SABAB_KERAK: 'Sababini yozing.',
  PROPUSK_KERAK: 'Materialni chiqarish uchun propusk kerak.', PROPUSK_BEKOR: 'Bu propusk bekor qilingan.', PROPUSK_MUDDATI: 'Propusk muddati tugagan.', PROPUSK_ISHLATILGAN: 'Bu propusk ishlatib bo‘lingan.',
  ALLAQACHON_CHIQQAN: 'Bu allaqachon chiqib ketgan deb yozilgan.', YOZUV_TUZATILGAN: 'Bu yozuv tuzatilgan.', BOG_TOPILMADI: 'Kirish yozuvi topilmadi.',
  MANBA_TOPILMADI: 'Kutilgan yuk topilmadi yoki bekor qilingan.', MANBA_KELGAN: 'Bu yuk kelgan deb yozilgan.',
  VAQT_ESKI: 'Yozuv juda eski (7 kundan oldin).', VAQT_KELAJAK: 'Telefon soati noto‘g‘ri: soatni tekshiring.',
  KADR_BOGLANMAGAN: 'Siz hali xodimlar ro‘yxatiga ulanmagansiz. Prorab yoki kadrlar bo‘limiga ayting.',
  QOROVUL_EMAS: 'Faqat qorovul rolidagi odamni biriktirish mumkin.', KUN_INVALID: 'Propusk muddatini tekshiring.',
  SOZLAMA_VAQT: 'Aylanish vaqtini tekshiring.', SOZLAMA_ORALIQ: 'Oraliq 15 daqiqadan kam va aylanish vaqtidan uzun bo‘lmasin.', SOZLAMA_INVALID: 'Aylanish sozlamasini tekshiring.',
  SANA_NOTOGRI: 'Bu kun juda eski yoki hali kelmagan.', XABAR_YOQ: 'Xabar topilmadi yoki boshqa obyektniki.',
  FOTO_INVALID: 'Rasm qabul qilinmadi. Qayta oling.', TUR_NOTOGRI: 'Rasm turi mos emas.', HAJM_NOTOGRI: 'Rasm juda katta.',
};
export const darvozaXato = (code: string): string => XATO[code] ?? 'Saqlab bo‘lmadi. Birozdan keyin qayta urinib ko‘ring.';

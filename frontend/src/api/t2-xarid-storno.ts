/**
 * Xarid kirimini qaytarish va xarid zanjiri (migratsiya 20270303131000). t2-xarid.ts davomi:
 *   to'langan xarid -> «To'lov belgisini qaytarish» (zayavka_xarid_tolov_bekor_v1, accounting.write), faqat shundan keyin kirimi qaytariladi;
 *   kelgan xarid -> «Kirimni bekor qilish» (zayavka_xarid_storno_v1, warehouse.receive) -> xarid yana «olindi», qayta qabul yoki «Xaridni bekor qilish»;
 *   so'rov -> smeta qatori (zayavka_qator_bogla_v1, procurement.write, ixtiyoriy); smeta -> xarid -> kirim -> M-29 (zayavka_zanjir_v1, faqat o'qish).
 * Server hali yangilanmagan bo'lsa code = 'FUNKSIYA_YOQ': ekran ishlayveradi va sababini aytadi. Noma'lum son — null (0 emas).
 */
import { yozAmali, yangiOperationId, type AktNatija } from './supabase';
import { vaqtliOqish } from './vaqtli-fetch';

export type Rad = { ok: false; code?: string; error?: string; javob: Record<string, unknown> };
export type StornoTayyor = { ok: true; takror: boolean; miqdor: number | null; birligi: string; qoldiqKeyin: number | null; zayavkaHolat: string; nazoratBekor: boolean;
  /** Yetishmagan qismi boshqa xarid bilan olingan bo'lsa server xarid miqdorini so'rovning qolganigacha tushiradi. */ xaridOldin: number | null; xaridMiqdor: number | null };
export type StornoNatija = StornoTayyor | Rad;

export type KelganXarid = { id: number; zayavka_id: number; obyekt_id: number; obyekt: string | null; nomi: string; birligi: string; miqdor: number | null; keldi_miqdor: number | null; yetkazuvchi: string; keldi_vaqt: string | null };
export type ZanjirKirim = { harakat_id: number; sana: string | null; miqdor: number | null; bekor: boolean; sabab: string | null };
export type ZanjirSmeta = { qator_id: number; kod: string | null; nomi: string; birligi: string | null; hajm: number | null; eski: boolean; manba: 'zayavka' | 'maydon' | 'tender' };
export type ZanjirXarid = { id: number; holat: string; miqdor: number | null; birligi: string; yetkazuvchi: string; narx: number | null; kirimlar: ZanjirKirim[] | null; /** Qaytarilgan «to'landi» belgilari (narx yopiq odamga kelmaydi). */ tolovBekorlar: { belgilangan: string | null; vaqt: string | null; sabab: string | null }[] | null };
export type ZanjirBuyurtma = { buyurtma_id: number; qator_id: number; nomi: string; holat: string; miqdor: number | null; birligi: string; yetkazuvchi: string | null; narx: number | null; kirimlar: ZanjirKirim[] | null };
export type ZanjirM29 = { harakat_id: number; davr: string | null; miqdor: number | null; birligi: string | null; bekor: boolean };
export type Zanjir = {
  zayavka: { id: number; nomi: string; miqdor: number | null; birligi: string | null; holat: string; yetkazildi: number | null; obyekt_id: number | null; obyekt: string | null };
  /** null — bog'lanmagan (nomdan taxmin qilinmaydi); smetaNoaniq > 1 — bir nechta turli qator topilgan. */
  smeta: ZanjirSmeta | null; smetaNoaniq: number;
  xaridlar: ZanjirXarid[] | null; buyurtmalar: ZanjirBuyurtma[] | null; omborKirimlari: ZanjirKirim[] | null; m29: ZanjirM29[] | null;
};
export type ZanjirJavob = { zanjirlar: Zanjir[]; jami: number; zayavkasizBuyurtmalar: ZanjirBuyurtma[] | null; narxOchiq: { xarid: boolean; buyurtma: boolean } };

type Obyekt = Record<string, unknown>;
const obyektmi = (x: unknown): x is Obyekt => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (v: unknown): number => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const sonYoki = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export const matnYoki = (v: unknown): string | null => (v == null || v === '' ? null : String(v));
/** Yo'q bo'g'in null bo'lib keladi va null bo'lib qoladi («bog'lanmagan»). */
export const royxatYoki = <T>(v: unknown, f: (o: Obyekt) => T): T[] | null => (Array.isArray(v) && v.length ? v.filter(obyektmi).map(f) : null);

export async function yoz(yuk: Obyekt): Promise<{ ok: true; javob: Obyekt } | Rad> {
  const r = await yozAmali({ ...yuk, operation_id: yuk.operation_id ?? yangiOperationId() }) as AktNatija & Obyekt;
  return r.ok ? { ok: true, javob: r } : { ok: false, code: typeof r.code === 'string' ? r.code : undefined, error: r.error, javob: r };
}

export async function xaridKirimStorno(p: { kompaniyaId: number; xaridId: number; sabab: string; operationId?: string }): Promise<StornoNatija> {
  const r = await yoz({ amal: 'zayavka_xarid_storno_v1', kompaniya_id: p.kompaniyaId, xarid_id: p.xaridId, sabab: p.sabab, operation_id: p.operationId });
  if (!r.ok) return r;
  const j = r.javob;
  return { ok: true, takror: j.takror === true, miqdor: sonYoki(j.miqdor), birligi: String(j.birligi ?? ''), qoldiqKeyin: sonYoki(j.qoldiq_keyin), zayavkaHolat: String(j.zayavka_holat ?? ''),
    nazoratBekor: j.nazorat_bekor === true, xaridOldin: sonYoki(j.xarid_oldin), xaridMiqdor: sonYoki(j.xarid_miqdor) };
}

/** «To'landi» belgisini qaytarish (accounting.write): faqat belgi, pul yozuvi emas. To'langan xarid kirimini qaytarishdan oldin kerak. */
export const xaridTolovBekor = (p: { kompaniyaId: number; xaridId: number; sabab: string; operationId?: string }) =>
  yoz({ amal: 'zayavka_xarid_tolov_bekor_v1', kompaniya_id: p.kompaniyaId, xarid_id: p.xaridId, sabab: p.sabab, operation_id: p.operationId });

/** qatorId = null — bog'ni olib tashlash. */
export const zayavkaQatorBogla = (p: { kompaniyaId: number; zayavkaId: number; qatorId: number | null; operationId?: string }) =>
  yoz({ amal: 'zayavka_qator_bogla_v1', kompaniya_id: p.kompaniyaId, zayavka_id: p.zayavkaId, qator_id: p.qatorId, operation_id: p.operationId });

export async function oqi(yuk: Obyekt): Promise<{ ok: true; natija: Obyekt } | Rad> {
  try {
    const r = await vaqtliOqish('/api/sb', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const j: unknown = await r.json().catch(() => null);
    const tana = obyektmi(j) ? j : {};
    const n = tana.natija;
    if (tana.ok === true && obyektmi(n) && n.ok === true) return { ok: true, natija: n };
    const rad = tana.ok === true && obyektmi(n) ? n : tana;
    return { ok: false, code: typeof rad.code === 'string' ? rad.code : undefined, error: matnYoki(rad.error) ?? undefined, javob: rad };
  } catch (e) { return { ok: false, error: e instanceof Error ? e.message : undefined, javob: {} }; }
}

export async function kelganXaridlarOl(kompaniyaId: number, obyektId?: number | null, qidiruv = ''): Promise<{ ok: true; kirimlar: KelganXarid[]; jami: number } | Rad> {
  const r = await oqi({ soro: 'zayavka_kirimlar_v1', kompaniya_id: kompaniyaId, ...(obyektId ? { obyekt_id: obyektId } : {}), ...(qidiruv ? { qidiruv } : {}) });
  if (!r.ok) return r;
  const kirimlar = royxatYoki(r.natija.kirimlar, (o): KelganXarid => ({ id: son(o.id), zayavka_id: son(o.zayavka_id), obyekt_id: son(o.obyekt_id), obyekt: matnYoki(o.obyekt), nomi: String(o.nomi ?? '—'),
    birligi: String(o.birligi ?? ''), miqdor: sonYoki(o.miqdor), keldi_miqdor: sonYoki(o.keldi_miqdor), yetkazuvchi: String(o.yetkazuvchi ?? ''), keldi_vaqt: matnYoki(o.keldi_vaqt) })) ?? [];
  return { ok: true, kirimlar, jami: sonYoki(r.natija.jami) ?? kirimlar.length };
}

export type TolanganXarid = { id: number; obyekt: string | null; nomi: string; birligi: string; miqdor: number | null; summa: number | null; yetkazuvchi: string; keldi: boolean; /** Yetkazuvchiga dalolatnoma bilan qaytarilgan miqdor (0 — yo'q). */ qaytarilgan: number; tolandi: string | null; /** Belgi qo'yilgan oy buxgalteriyada yopilgan. */ oyYopiq: boolean };
export async function tolanganXaridlarOl(kompaniyaId: number, qidiruv = ''): Promise<{ ok: true; xaridlar: TolanganXarid[]; jami: number } | Rad> {
  const r = await oqi({ soro: 'zayavka_tolangan_v1', kompaniya_id: kompaniyaId, ...(qidiruv ? { qidiruv } : {}) });
  if (!r.ok) return r;
  const xaridlar = royxatYoki(r.natija.xaridlar, (o): TolanganXarid => ({ id: son(o.id), obyekt: matnYoki(o.obyekt), nomi: String(o.nomi ?? '—'), birligi: String(o.birligi ?? ''), miqdor: sonYoki(o.miqdor),
    summa: sonYoki(o.summa), yetkazuvchi: String(o.yetkazuvchi ?? ''), keldi: o.holat === 'keldi', qaytarilgan: son(o.qaytarilgan), tolandi: matnYoki(o.tolandi), oyYopiq: o.oy_yopiq === true })) ?? [];
  return { ok: true, xaridlar, jami: sonYoki(r.natija.jami) ?? xaridlar.length };
}

const kirim = (o: Obyekt): ZanjirKirim => ({ harakat_id: son(o.harakat_id), sana: matnYoki(o.sana), miqdor: sonYoki(o.miqdor), bekor: o.bekor === true, sabab: matnYoki(o.sabab) });
const buyurtma = (o: Obyekt): ZanjirBuyurtma => ({ buyurtma_id: son(o.buyurtma_id), qator_id: son(o.qator_id), nomi: String(o.nomi ?? '—'), holat: String(o.holat ?? ''), miqdor: sonYoki(o.miqdor),
  birligi: String(o.birligi ?? ''), yetkazuvchi: matnYoki(o.yetkazuvchi), narx: sonYoki(o.narx), kirimlar: royxatYoki(o.kirimlar, kirim) });

export function zanjirTozala(o: Obyekt): Zanjir {
  const z = obyektmi(o.zayavka) ? o.zayavka : {};
  const s = obyektmi(o.smeta) ? o.smeta : null;
  return {
    zayavka: { id: son(z.id), nomi: String(z.nomi ?? '—'), miqdor: sonYoki(z.miqdor), birligi: matnYoki(z.birligi), holat: String(z.holat ?? ''), yetkazildi: sonYoki(z.yetkazildi), obyekt_id: sonYoki(z.obyekt_id), obyekt: matnYoki(z.obyekt) },
    smeta: s && { qator_id: son(s.qator_id), kod: matnYoki(s.kod), nomi: String(s.nomi ?? '—'), birligi: matnYoki(s.birligi), hajm: sonYoki(s.hajm), eski: s.versiya_holat !== 'faol',
      manba: s.manba === 'maydon' || s.manba === 'tender' ? s.manba : 'zayavka' },
    smetaNoaniq: son(o.smeta_noaniq),
    xaridlar: royxatYoki(o.xaridlar, (x): ZanjirXarid => ({ id: son(x.id), holat: String(x.holat ?? ''), miqdor: sonYoki(x.miqdor), birligi: String(x.birligi ?? ''), yetkazuvchi: String(x.yetkazuvchi ?? ''),
      narx: sonYoki(x.narx), kirimlar: royxatYoki(x.kirimlar, kirim),
      tolovBekorlar: royxatYoki(x.tolov_tarix, (e) => ({ belgilangan: matnYoki(e.belgilangan), vaqt: matnYoki(e.vaqt), sabab: matnYoki(e.sabab) })) })),
    buyurtmalar: royxatYoki(o.buyurtmalar, buyurtma), omborKirimlari: royxatYoki(o.ombor_kirimlari, kirim),
    m29: royxatYoki(o.m29, (m): ZanjirM29 => ({ harakat_id: son(m.harakat_id), davr: matnYoki(m.davr), miqdor: sonYoki(m.miqdor), birligi: matnYoki(m.birligi), bekor: m.bekor === true })),
  };
}

/** So'rov yoki smeta qatori bo'yicha (aynan bittasi). */
export async function xaridZanjirOl(kompaniyaId: number, p: { zayavkaId: number } | { smetaQatorId: number }): Promise<{ ok: true; natija: ZanjirJavob } | Rad> {
  const r = await oqi({ soro: 'zayavka_zanjir_v1', kompaniya_id: kompaniyaId, ...('zayavkaId' in p ? { zayavka_id: p.zayavkaId } : { smeta_qator_id: p.smetaQatorId }) });
  if (!r.ok) return r;
  const n = r.natija; const ochiq = obyektmi(n.narx_ochiq) ? n.narx_ochiq : {};
  const zanjirlar = royxatYoki(n.zanjirlar, zanjirTozala) ?? [];
  return { ok: true, natija: { zanjirlar, jami: sonYoki(n.jami) ?? zanjirlar.length, zayavkasizBuyurtmalar: royxatYoki(n.zayavkasiz_buyurtmalar, buyurtma), narxOchiq: { xarid: ochiq.xarid === true, buyurtma: ochiq.buyurtma === true } } };
}

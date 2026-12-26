/**
 * Subpudrat qamrovi (ajratish → kelishuv → oyna obyekt → F-2) klienti. Shlyuz: /api/tomon; server: 20270301110000.
 * tomonOqi/tomonYoz o'rniga o'z so'rovi: rad javobidagi `qatorlar`/`versiya` ham kerak. Har javob chegarada tekshiriladi.
 * SP ko'rinishi uchun qatorlar faqat ruxsat etilgan maydonlardan qayta yig'iladi (`qatorTozala`).
 */
import { yangiOperationId } from '../../api/supabase';

export type Usul = 'koef' | 'birlik' | 'foiz';
export type Holat = 'qoralama' | 'taklif' | 'qarshi' | 'imzolangan' | 'rad' | 'bekor';
export type Tomon = 'bp' | 'sp';
export type Param = { k?: number; foizlar?: Record<string, number> };

export type Bola = { qator_id: number | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; transport_usul: string | null; norma: number | null; hajm: number | null; narx: number | null; summa: number | null };
export type Qator = { qator_id: number; hajm: number | null; bolim: string | null; tur: string | null; kod: string | null; nom: string | null; birlik: string | null; kat: string | null; transport_usul: string | null; narx: number | null; birlik_narx: number | null; ish_narx: number | null; summa: number | null; bolalar: Bola[] };
export type Qamrov = { id: number; tomon: Tomon; bp_nom: string | null; sp_nom: string | null; aloqa_id: number; obyekt_id: number | null; obyekt_nom: string | null; oyna_obyekt_id: number | null; usul: Usul; qqs_foiz: number; holat: Holat; versiya: number; mening_navbatim: boolean; yangilandi: string | null };
export type Versiya = { raqam: number; kim_tomon: Tomon; holat: string; param: Param; qatorlar: Qator[]; izoh: string | null; vaqt: string | null };
export type Tafsilot = { qamrov: Pick<Qamrov, 'id' | 'tomon' | 'usul' | 'qqs_foiz' | 'holat' | 'versiya' | 'obyekt_id' | 'obyekt_nom' | 'oyna_obyekt_id'>; versiyalar: Versiya[] };
export type HisobQator = { qator_id: number; bolim: string | null; kod: string | null; nom: string | null; birlik: string | null; hajm: number | null; bp_summa: number | null; sp_summa: number | null; marja: number | null };
export type Hisob = { qatorlar: HisobQator[]; razdellar: Array<{ bolim: string | null; bp_summa: number | null; sp_summa: number | null; marja: number | null }> };
export type KirQator = { qator_id: number; hajm?: number; narx?: number };

export type RadQator = { qator_id: number; sabab: string; qolgan_hajm?: number | null };
export type Rad = { ok: false; code: string | null; error: string; qatorlar: RadQator[] };
export type Javob<T> = { ok: true; natija: T } | Rad;

type Xom = Record<string, unknown>;
const obj = (x: unknown): x is Xom => !!x && typeof x === 'object' && !Array.isArray(x);
const son = (x: unknown): number | null => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));
const matn = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const radJavob = (d: Xom): Rad => ({ ok: false, code: matn(d.code), error: matn(d.error) ?? '', qatorlar: Array.isArray(d.qatorlar) ? (d.qatorlar as RadQator[]) : [] });
const shaklXato: Rad = { ok: false, code: 'SHAKL', error: '', qatorlar: [] };

async function sorov(url: string, init?: RequestInit): Promise<Xom> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', ...init });
    const d: unknown = await r.json();
    return obj(d) ? d : { ok: false, code: 'SHAKL' };
  } catch (e) { return { ok: false, code: 'TARMOQ', error: e instanceof Error ? e.message : String(e) }; }
}
function oqi<T>(bolim: string, kid: number, params: Record<string, number>, tekshir: (d: Xom) => T | null): Promise<Javob<T>> {
  const q = new URLSearchParams({ bolim, kompaniya_id: String(kid) });
  for (const [k, v] of Object.entries(params)) q.set(k, String(v));
  return sorov('/api/tomon?' + q.toString()).then((d) => {
    if (d.ok !== true) return radJavob(d);
    const n = tekshir(d);
    return n == null ? shaklXato : { ok: true as const, natija: n };
  });
}
function yoz<T>(amal: string, kid: number, yuk: Xom, tekshir: (d: Xom) => T | null): Promise<Javob<T>> {
  return sorov('/api/tomon', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal, kompaniya_id: kid, ...yuk }) }).then((d) => {
    if (d.ok !== true) return radJavob(d);
    const n = tekshir(d);
    return n == null ? shaklXato : { ok: true as const, natija: n };
  });
}

function bolaTozala(b: Xom): Bola {
  return { qator_id: son(b.qator_id), tur: matn(b.tur), kod: matn(b.kod), nom: matn(b.nom), birlik: matn(b.birlik), kat: matn(b.kat), transport_usul: matn(b.transport_usul), norma: son(b.norma), hajm: son(b.hajm), narx: son(b.narx), summa: son(b.summa) };
}
/** Faqat kelishuv maydonlari: javobda boshqa narsa (BP narxi, marja) bo'lsa ham ekranga yetib bormaydi. */
export function qatorTozala(x: Xom): Qator {
  return {
    qator_id: Number(x.qator_id), hajm: son(x.hajm), bolim: matn(x.bolim), tur: matn(x.tur), kod: matn(x.kod), nom: matn(x.nom), birlik: matn(x.birlik), kat: matn(x.kat),
    transport_usul: matn(x.transport_usul), narx: son(x.narx), birlik_narx: son(x.birlik_narx), ish_narx: son(x.ish_narx), summa: son(x.summa),
    bolalar: Array.isArray(x.bolalar) ? (x.bolalar as Xom[]).filter(obj).map(bolaTozala) : [],
  };
}
function paramTozala(p: unknown): Param {
  if (!obj(p)) return {};
  const out: Param = {};
  if (son(p.k) != null) out.k = son(p.k) as number;
  if (obj(p.foizlar)) out.foizlar = Object.fromEntries(Object.entries(p.foizlar).flatMap(([k, v]) => (son(v) == null ? [] : [[k, son(v) as number]])));
  return out;
}

export const qamrovlarOl = (kid: number) => oqi<Qamrov[]>('sub_qamrovlar', kid, {}, (d) => (Array.isArray(d.qamrovlar) ? (d.qamrovlar as Qamrov[]) : null));

export const qamrovOl = (kid: number, id: number) => oqi<Tafsilot>('sub_qamrov', kid, { qamrov_id: id }, (d) => {
  if (!obj(d.qamrov) || !Array.isArray(d.versiyalar)) return null;
  const versiyalar = (d.versiyalar as Xom[]).map((v) => (obj(v) && Array.isArray(v.qatorlar) ? {
    raqam: Number(v.raqam), kim_tomon: (v.kim_tomon === 'sp' ? 'sp' : 'bp') as Tomon, holat: String(v.holat ?? ''), param: paramTozala(v.param),
    qatorlar: (v.qatorlar as Xom[]).filter(obj).map(qatorTozala), izoh: matn(v.izoh), vaqt: matn(v.vaqt),
  } : null));
  if (versiyalar.some((v) => v == null)) return null;
  const q = d.qamrov;
  return {
    qamrov: {
      id: Number(q.id), tomon: q.tomon === 'bp' ? 'bp' : 'sp', usul: q.usul as Usul, qqs_foiz: Number(q.qqs_foiz), holat: q.holat as Holat,
      versiya: Number(q.versiya), obyekt_id: son(q.obyekt_id), obyekt_nom: matn(q.obyekt_nom), oyna_obyekt_id: son(q.oyna_obyekt_id),
    },
    versiyalar: versiyalar as Versiya[],
  };
});

export const hisobOl = (kid: number, id: number) => oqi<Hisob>('sub_qamrov_hisob', kid, { qamrov_id: id }, (d) =>
  (Array.isArray(d.qatorlar) && Array.isArray(d.razdellar) ? { qatorlar: d.qatorlar as HisobQator[], razdellar: d.razdellar as Hisob['razdellar'] } : null));

export const qamrovSaqla = (kid: number, p: { aloqaId: number; obyektId: number; usul: Usul; param: Param; qatorlar: KirQator[]; qqsFoiz: number; qamrovId?: number | null; izoh?: string; operationId: string }) =>
  yoz<{ id: number; versiya: number }>('sub_qamrov_saqla', kid, {
    aloqa_id: p.aloqaId, obyekt_id: p.obyektId, usul: p.usul, param: p.param, qatorlar: p.qatorlar, qqs_foiz: p.qqsFoiz, qamrov_id: p.qamrovId ?? null, izoh: p.izoh ?? null, operation_id: p.operationId,
  }, (d) => (son(d.id) != null ? { id: Number(d.id), versiya: Number(d.versiya ?? 1) } : null));

export const qamrovYubor = (kid: number, id: number, operationId: string = yangiOperationId()) =>
  yoz<{ id: number }>('sub_qamrov_yubor', kid, { qamrov_id: id, operation_id: operationId }, (d) => (son(d.id) != null ? { id: Number(d.id) } : null));

export const qamrovBekor = (kid: number, id: number) => yoz<{ id: number }>('sub_qamrov_bekor', kid, { qamrov_id: id }, (d) => (son(d.id) != null ? { id: Number(d.id) } : null));

export const qamrovJavob = (kid: number, p: { id: number; versiya: number; javob: 'qabul' | 'qarshi' | 'rad'; param?: Param; narxlar?: Array<{ qator_id: number; narx: number }>; izoh?: string; operationId: string }) =>
  yoz<{ id: number; holat: Holat; oyna_obyekt_id: number | null }>('sub_qamrov_javob', kid, {
    qamrov_id: p.id, versiya: p.versiya, javob: p.javob, param: p.param ?? null, narxlar: p.narxlar ?? null, izoh: p.izoh || null, operation_id: p.operationId,
  }, (d) => (typeof d.holat === 'string' ? { id: Number(d.id), holat: d.holat as Holat, oyna_obyekt_id: son(d.oyna_obyekt_id) } : null));

export const f2Yubor = (kid: number, qamrovId: number, f2AktId: number, operationId: string, izoh?: string) =>
  yoz<{ sub_akt_id: number; holat: string }>('sub_f2_yubor', kid, { qamrov_id: qamrovId, f2_akt_id: f2AktId, izoh: izoh || null, operation_id: operationId },
    (d) => (son(d.sub_akt_id) != null ? { sub_akt_id: Number(d.sub_akt_id), holat: String(d.holat ?? '') } : null));

export { yangiOperationId };

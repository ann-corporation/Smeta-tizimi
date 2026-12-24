/**
 * Omborchi: tasdiqlangan talabnomalarni ombordan berish, qabul qilingan kirimlar va ularning asl hujjati.
 * Yagona server nuqtasi — `/api/ombor-buyruq` (aktor sessiyadan). Funksiya bazada bo'lmasa `MIGRATSIYA_YOQ`: ekran bo'limni ko'rsatmaydi.
 */
import type { OmborXato } from './t2-ombor';

export type OmborMosQoldiq = { nomi: string; birligi: string; qoldiq: number };
export type OmborZayavka = {
  id: number; obyekt_id: number; obyekt: string | null; nomi: string; birligi: string | null; miqdor: number; qolgan: number;
  kerak_sana: string | null; izoh: string | null; omborda: OmborMosQoldiq[];
};
export type OmborZayavkaNavbat = { ok: true; jami: number; qatorlar: OmborZayavka[] };
export type OmborBerdimNatija = { ok: true; takror: boolean; zayavka_holat: string | null; qolgan: number | null; qoldiq_keyin: number | null };
/** Qabul qilingan kirim: bekor qilingan bo'lsa — bekor yozuvi va sababi; asl hujjat bog'langan bo'lsa — hujjat raqami. */
export type OmborQabul = {
  id: number; sana: string; nomi: string; birligi: string; miqdor: number; postavshik: string | null; hujjatRaqami: string | null; manba: string;
  hujjatId: number | null; bekorId: number | null; bekorSabab: string | null;
};

const SHAKL: OmborXato = { ok: false, code: 'JAVOB_NOTOGRI' };
const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

type OkJavob = Record<string, unknown> & { ok: true };
async function chaqir(tana: Record<string, unknown>): Promise<OkJavob | OmborXato> {
  const ac = new AbortController(); const id = setTimeout(() => ac.abort(), 45_000);
  try {
    const r = await fetch('/api/ombor-buyruq', { method: 'POST', credentials: 'same-origin', signal: ac.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tana) });
    const j: unknown = await r.json().catch(() => null);
    if (!obj(j)) return { ok: false, code: 'HTTP_' + r.status };
    return j.ok === true ? j as OkJavob : { ...j, ok: false, code: matn(j.code) ?? undefined } as OmborXato;
  } catch { return { ok: false, code: 'NETWORK' }; } finally { clearTimeout(id); }
}

function zayavkaOqi(x: unknown): OmborZayavka | null {
  if (!obj(x)) return null;
  const id = son(x.id), obyekt = son(x.obyekt_id), miqdor = son(x.miqdor), qolgan = son(x.qolgan), nomi = matn(x.nomi);
  if (id == null || obyekt == null || miqdor == null || qolgan == null || !nomi || !Array.isArray(x.omborda)) return null;
  const omborda = x.omborda.flatMap((o: unknown): OmborMosQoldiq[] => {
    const q = obj(o) ? son(o.qoldiq) : null; const n = obj(o) ? matn(o.nomi) : null; const b = obj(o) ? matn(o.birligi) : null;
    return q == null || !n || !b ? [] : [{ nomi: n, birligi: b, qoldiq: q }];
  });
  return { id, obyekt_id: obyekt, obyekt: matn(x.obyekt), nomi, birligi: matn(x.birligi), miqdor, qolgan, kerak_sana: matn(x.kerak_sana), izoh: matn(x.izoh), omborda };
}

export async function omborZayavkalar(kompaniyaId: number, skladId: number): Promise<OmborZayavkaNavbat | OmborXato> {
  const r = await chaqir({ amal: 'zayavkalar', kompaniya_id: kompaniyaId, sklad_id: skladId });
  if (r.ok !== true) return r;
  if (!Array.isArray(r.qatorlar)) return SHAKL;
  const q = r.qatorlar.map(zayavkaOqi);
  if (q.some((x) => x == null)) return SHAKL;
  return { ok: true, jami: son(r.jami) ?? q.length, qatorlar: q as OmborZayavka[] };
}

export async function omborZayavkaBer(kompaniyaId: number, skladId: number, p: { zayavkaId: number; nomi: string; birligi: string; miqdor: number; operationId: string }): Promise<OmborBerdimNatija | OmborXato> {
  const r = await chaqir({ amal: 'zayavka_ber', kompaniya_id: kompaniyaId, sklad_id: skladId, zayavka_id: p.zayavkaId, nomi: p.nomi, birligi: p.birligi, miqdor: p.miqdor, operation_id: p.operationId });
  if (r.ok !== true) return r;
  if (son(r.markaz_harakat_id) == null) return SHAKL;
  return { ok: true, takror: r.takror === true, zayavka_holat: matn(r.zayavka_holat), qolgan: son(r.qolgan), qoldiq_keyin: son(r.qoldiq_keyin) };
}

export async function omborHujjatBogla(kompaniyaId: number, skladId: number, documentId: number, harakatlar: number[]): Promise<{ ok: true; boglandi: number } | OmborXato> {
  const r = await chaqir({ amal: 'hujjat_bogla', kompaniya_id: kompaniyaId, sklad_id: skladId, document_id: documentId, harakatlar });
  if (r.ok !== true) return r;
  const n = son(r.boglandi);
  return n == null ? SHAKL : { ok: true, boglandi: n };
}

export async function omborQabullar(kompaniyaId: number, skladId: number, p: { qidir?: string; limit: number; offset: number }): Promise<{ ok: true; jami: number; qatorlar: OmborQabul[] } | OmborXato> {
  const r = await chaqir({ amal: 'royxat', kompaniya_id: kompaniyaId, sklad_id: skladId, filtr: { operatsiya: 'prixod', ...(p.qidir ? { qidir: p.qidir } : {}) }, limit: p.limit, offset: p.offset });
  if (r.ok !== true) return r;
  if (!Array.isArray(r.qatorlar)) return SHAKL;
  const q = r.qatorlar.flatMap((x: unknown): OmborQabul[] => {
    if (!obj(x)) return [];
    const id = son(x.id), miqdor = son(x.obyomi), nomi = matn(x.nomi), k = obj(x.qoshimcha) ? x.qoshimcha : {};
    if (id == null || miqdor == null || !nomi) return [];
    return [{ id, sana: String(x.sana ?? ''), nomi, birligi: String(x.birligi ?? ''), miqdor, postavshik: matn(x.postavshik), hujjatRaqami: matn(x.sf_tasdiq), manba: String(x.manba ?? ''),
      hujjatId: son(k.hujjat_id), bekorId: son(k.bekor_id) ?? (x.teskari === true ? 0 : null), bekorSabab: matn(k.bekor_sabab) }];
  });
  if (q.length !== r.qatorlar.length) return SHAKL;
  return { ok: true, jami: son(r.jami) ?? q.length, qatorlar: q };
}

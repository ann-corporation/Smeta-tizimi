/**
 * hujjat-tayyor.ts - F-2 ning Diskdagi TAYYOR (yangilangan) versiyasini berish: tezkor yo'l (egasi 2026-11-19).
 * Diskdagi versiya yangi bo'lsa (navbatda kutmoqda/ishlanmoqda yo'q) - bayt Diskdan olinadi, qayta yasalmaydi; eskirgan/yo'q bo'lsa `null`
 * qaytadi va chaqiruvchi (hujjat-yarat, MCP f2_excel) mavjud `f2Yasa` yo'liga tushadi.
 * TOKEN bu yerda yechilmaydi: chaqiruvchi `serverSarfla` ni (obyekt+oy+raqam kaliti, qayta yuklash bepul) o'zi chaqiradi - yuklab olish vaqtida.
 */
import { sbT2AktReestrOl } from '../../src/api/supabase';
import { f2HujjatKaliti } from '../../src/api/f2-hujjat-kontekst';
import { mazmunXeshi } from '../../src/api/mazmun-xesh';
import { kengaytmaBilan } from '../../src/lib/hujjat-paket/fayl-nomi';
import { f2Manba } from '../../src/lib/disk-hujjat';
import { diskVersiyasiEskirgan } from '../../src/lib/hujjat-paket/nomzod';
import { Rad, f2DiskkaArxivlansinmi, type F2YasaAkt, type Tayyor } from './hujjat-f2';

export type TayyorOlDeps = {
  /** Supabase RPC (service). */
  rpc: (nom: string, args: Record<string, unknown>) => Promise<{ httpOk: boolean; body: Record<string, any> | null }>;
  /** R2 dan bayt (kalit bo'yicha), yo'q bo'lsa null. */
  r2Bayt: (kalit: string) => Promise<Uint8Array | null>;
};

export type DiskTayyorNatija = Tayyor & { diskVersiya: number | null; yangilandi: string | null };
type TayyorOlParametr = { actorId: number; kompaniyaId: number; obyektId: number; aktId: number };

export async function f2DiskdanTayyor(d: TayyorOlDeps, p: TayyorOlParametr): Promise<DiskTayyorNatija | null> {
  const h = await d.rpc('t2_hujjat_tayyor_ol_v1', { p_actor: p.actorId, p_kompaniya: p.kompaniyaId, p_akt_id: p.aktId });
  if (!h.httpOk || h.body?.ok !== true || h.body.eskirgan === true || h.body.fayl_id == null || diskVersiyasiEskirgan(h.body)) return null;
  const reestr = await sbT2AktReestrOl(p.obyektId, 'f2');
  const akt = reestr.ok ? (reestr.qatorlar ?? []).find((a) => a.id === p.aktId) : null;
  if (!akt || akt.kompaniya_id !== p.kompaniyaId || !f2DiskkaArxivlansinmi(akt)) return null;
  const y = await d.rpc('t2_hm_yuklab_v1', { p_actor: p.actorId, p_fayl_id: Number(h.body.fayl_id), p_raqam: h.body.versiya != null ? Number(h.body.versiya) : null });
  if (!y.httpOk || y.body?.ok !== true) return null;
  return tayyorNatija(d, p.obyektId, akt, { ...y.body, versiya: h.body.versiya, yangilandi: h.body.yangilandi });
}

/** Serverdagi tayyor fayl uchun akt reestrisiz, ruxsat va aniq versiyani bitta RPC orqali tekshirish. */
export async function f2DiskdanTezOl(d: TayyorOlDeps, p: TayyorOlParametr): Promise<DiskTayyorNatija | null> {
  const javob = await d.rpc('t2_hujjat_tayyor_ol_v2', { p_actor: p.actorId, p_kompaniya: p.kompaniyaId, p_obyekt: p.obyektId, p_akt_id: p.aktId }).catch(() => null);
  const b = javob?.body;
  if (['42501', 'RUXSAT_YOQ'].includes(String(b?.code))) throw new Rad(403, 'RUXSAT_YOQ', 'Bu hujjatga ruxsat yo‘q');
  if (b?.code === 'VERSIYA_TOPILMADI' || b?.code === 'FAYL_TOPILMADI') return null;
  if (!javob?.httpOk || b?.ok !== true) throw new Rad(503, 'TAYYOR_HOLAT_OQILMADI', 'Tayyor hujjat holati o‘qilmadi');
  if (b.topildi !== true || Number(b.akt?.id) !== p.aktId || typeof b.kalit !== 'string' || !b.kalit) return null;
  return tayyorNatija(d, p.obyektId, b.akt, b);
}

async function tayyorNatija(d: TayyorOlDeps, obyektId: number, akt: F2YasaAkt, fayl: Record<string, unknown>): Promise<DiskTayyorNatija | null> {
  const bytes = await d.r2Bayt(String(fayl.kalit));
  if (!bytes || !bytes.byteLength) return null;
  const xesh = f2HujjatKaliti(obyektId, akt.oy || '', akt.raqam ?? null, akt.id) ?? `akt:${akt.id}:${await mazmunXeshi(bytes)}`;
  return {
    bytes, faylNomi: kengaytmaBilan(String(fayl.nom || `F-2_${akt.id}`), bytes, fayl.mime ? String(fayl.mime) : null), turi: 'f2_hujjat', obyektId, davr: akt.oy || null, xesh, arxivla: false,
    manba: f2Manba({ aktId: akt.id, raqam: akt.raqam ?? null, obyekt: akt.obyekt || null, oy: akt.oy || null }),
    diskVersiya: fayl.versiya != null ? Number(fayl.versiya) : null, yangilandi: typeof fayl.yangilandi === 'string' ? fayl.yangilandi : null,
  };
}

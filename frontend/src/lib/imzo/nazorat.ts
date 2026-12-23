/** Imzo nazorati javobi (t2_imzo_nazorat_v1): turlar va chegara tahlili - sahifa va yordamchi uchun bitta. Chala javob - null, hech qachon «hammasi joyida» emas. */
import { QISM_NOMI, XULOSA_MATNI, type Rang, type Xulosa } from './qr-holat';
import { turiNomi } from './turi';
import { tokenMi } from './yadro';

export type KutTuri = 'zanjir' | 'taqdim' | 'f2' | 'spisaniya' | 'shartnoma';
export type Kutayotgan = { tur: KutTuri; id: number; nom: string; rol: string; kompaniya: string | null; ozimiz: boolean; kim: string | null; muddat: string | null; kun: number | null };
export type EskiNusxa = { token: string; xulosa: Xulosa; rang: Rang; sarlavha: string; turi: string; raqam: string | null; davr: string | null; chiqarilgan: string | null; ozgargan: string[]; kim: string | null };
export type Nazorat = { kutmoqda: Kutayotgan[] | null; jami: number; nusxalar: EskiNusxa[]; tekshirildi: number; keyingi: number | null };
export type X = Record<string, unknown>;
export const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
export const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const id = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
export const obj = (v: unknown): X => (v && typeof v === 'object' && !Array.isArray(v) ? v as X : {});
export const TURLAR: ReadonlySet<string> = new Set<KutTuri>(['zanjir', 'taqdim', 'f2', 'spisaniya', 'shartnoma']);

export function imzoNazoratTahlil(j: X, dan: number | null): Nazorat | null {
  if (!Array.isArray(j.nusxalar) || son(j.tekshirildi) == null || (dan == null && !Array.isArray(j.kutmoqda))) return null;
  const kutmoqda = Array.isArray(j.kutmoqda) ? j.kutmoqda.map(obj).filter((q) => TURLAR.has(String(q.tur)) && id(q.id)).map((q): Kutayotgan => ({
    tur: q.tur as KutTuri, id: id(q.id) as number, nom: matn(q.nom) ?? '—', rol: String(q.rol ?? ''), kompaniya: matn(q.kompaniya), ozimiz: q.ozimiz === true, kim: matn(q.kim), muddat: matn(q.muddat), kun: son(q.kun),
  })) : null;
  const nusxalar = j.nusxalar.map(obj).filter((q) => tokenMi(q.token) && Object.hasOwn(XULOSA_MATNI, String(q.xulosa))).map((q): EskiNusxa => {
    const h = obj(q.hujjat); const x = q.xulosa as Xulosa;
    return { token: q.token as string, xulosa: x, rang: XULOSA_MATNI[x].rang, sarlavha: XULOSA_MATNI[x].sarlavha, turi: turiNomi(h.turi), raqam: matn(h.raqam), davr: matn(h.oy), chiqarilgan: matn(h.chiqarilgan),
      ozgargan: (Array.isArray(q.ozgargan) ? q.ozgargan : []).filter((k): k is string => typeof k === 'string' && Object.hasOwn(QISM_NOMI, k)).map((k) => QISM_NOMI[k]), kim: matn(q.kim) };
  });
  return { kutmoqda, jami: son(j.kutmoqda_jami) ?? kutmoqda?.length ?? 0, nusxalar, tekshirildi: j.tekshirildi as number, keyingi: id(j.keyingi) };
}

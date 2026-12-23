/**
 * api/t2-imzo-nazorat.ts - rahbarning «Imzo nazorati» (GET /api/imzo?amal=nazorat|qayta). Rol va kompaniya SQL da tekshiriladi; summa kelmaydi.
 * Chala javob (masalan faqat {ok:true}) hech qachon «hammasi joyida» deb ko'rsatilmaydi - SERVER_XATO bo'ladi.
 */
import type { Javob } from './t2-imzo';
import { QISM_NOMI, XULOSA_MATNI, type Rang, type Xulosa } from '../lib/imzo/qr-holat';
import { turiNomi } from '../lib/imzo/turi';
import { tokenMi } from '../lib/imzo/yadro';

export type KutTuri = 'zanjir' | 'taqdim' | 'f2' | 'spisaniya' | 'shartnoma';
export type Kutayotgan = { tur: KutTuri; id: number; nom: string; rol: string; kompaniya: string | null; ozimiz: boolean; kim: string | null; muddat: string | null; kun: number | null };
export type EskiNusxa = { token: string; xulosa: Xulosa; rang: Rang; sarlavha: string; turi: string; raqam: string | null; davr: string | null; chiqarilgan: string | null; ozgargan: string[]; kim: string | null };
export type Nazorat = { kutmoqda: Kutayotgan[] | null; jami: number; nusxalar: EskiNusxa[]; tekshirildi: number; keyingi: number | null };
export type Reja = 'aniq' | 'tanlash' | 'topilmadi';
export type QaytaReja = { turlar: { turi: string; soni: number }[] | null; qatorlar: { token: string; turi: string; nom: string | null; chiqarilgan: string | null; reja: Reja }[]; keyingi: number | null };

type X = Record<string, unknown>;
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const id = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : null);
const obj = (v: unknown): X => (v && typeof v === 'object' && !Array.isArray(v) ? v as X : {});
const TURLAR: ReadonlySet<string> = new Set<KutTuri>(['zanjir', 'taqdim', 'f2', 'spisaniya', 'shartnoma']);
const REJALAR: ReadonlySet<string> = new Set<Reja>(['aniq', 'tanlash', 'topilmadi']);
const XATO = { ok: false as const, code: 'SERVER_XATO', status: 200 };

async function ol(qs: string): Promise<{ ok: true; j: X } | { ok: false; code: string; status: number }> {
  try {
    const r = await fetch('/api/imzo?' + qs);
    const j = await r.json().catch(() => null) as X | null;
    if (r.ok && j?.ok === true) return { ok: true, j };
    return { ok: false, code: typeof j?.code === 'string' ? j.code : 'SERVER_XATO', status: r.status };
  } catch { return { ok: false, code: 'TARMOQ', status: 0 }; }
}
const savol = (amal: string, kompaniyaId: number, dan: number | null) => `amal=${amal}&kompaniya_id=${kompaniyaId}${dan ? '&dan=' + dan : ''}`;

export async function nazoratOl(kompaniyaId: number, dan: number | null): Promise<Javob<Nazorat>> {
  const r = await ol(savol('nazorat', kompaniyaId, dan));
  if (!r.ok) return r;
  const { j } = r;
  if (!Array.isArray(j.nusxalar) || son(j.tekshirildi) == null || (dan == null && !Array.isArray(j.kutmoqda))) return XATO;
  const kutmoqda = Array.isArray(j.kutmoqda) ? j.kutmoqda.map(obj).filter((q) => TURLAR.has(String(q.tur)) && id(q.id)).map((q): Kutayotgan => ({
    tur: q.tur as KutTuri, id: id(q.id) as number, nom: matn(q.nom) ?? '—', rol: String(q.rol ?? ''), kompaniya: matn(q.kompaniya), ozimiz: q.ozimiz === true, kim: matn(q.kim), muddat: matn(q.muddat), kun: son(q.kun),
  })) : null;
  const nusxalar = j.nusxalar.map(obj).filter((q) => tokenMi(q.token) && Object.hasOwn(XULOSA_MATNI, String(q.xulosa))).map((q): EskiNusxa => {
    const h = obj(q.hujjat); const x = q.xulosa as Xulosa;
    return { token: q.token as string, xulosa: x, rang: XULOSA_MATNI[x].rang, sarlavha: XULOSA_MATNI[x].sarlavha, turi: turiNomi(h.turi), raqam: matn(h.raqam), davr: matn(h.oy), chiqarilgan: matn(h.chiqarilgan),
      ozgargan: (Array.isArray(q.ozgargan) ? q.ozgargan : []).filter((k): k is string => typeof k === 'string' && Object.hasOwn(QISM_NOMI, k)).map((k) => QISM_NOMI[k]), kim: matn(q.kim) };
  });
  return { ok: true, kutmoqda, jami: son(j.kutmoqda_jami) ?? kutmoqda?.length ?? 0, nusxalar, tekshirildi: j.tekshirildi as number, keyingi: id(j.keyingi) };
}

/** Qayta chiqarish REJASI: faqat o'qiydi. Bajarish yo'li yo'q (egasi qarori kutilmoqda). */
export async function qaytaRejaOl(kompaniyaId: number, dan: number | null): Promise<Javob<QaytaReja>> {
  const r = await ol(savol('qayta', kompaniyaId, dan));
  if (!r.ok) return r;
  const { j } = r;
  if (j.dry_run !== true || !Array.isArray(j.qatorlar)) return XATO;
  return { ok: true, turlar: dan == null ? Object.entries(obj(j.turlar)).map(([k, v]) => ({ turi: turiNomi(k), soni: son(v) ?? 0 })).sort((a, b) => b.soni - a.soni) : null,
    qatorlar: j.qatorlar.map(obj).filter((q) => tokenMi(q.token) && REJALAR.has(String(q.reja))).map((q) => ({ token: q.token as string, turi: turiNomi(q.turi), nom: matn(q.nom), chiqarilgan: matn(q.chiqarilgan), reja: q.reja as Reja })), keyingi: id(j.keyingi) };
}

/**
 * api/t2-imzo-nazorat.ts - rahbarning «Imzo nazorati» (GET /api/imzo?amal=nazorat|qayta). Rol va kompaniya SQL da tekshiriladi; summa kelmaydi.
 * Chala javob (masalan faqat {ok:true}) hech qachon «hammasi joyida» deb ko'rsatilmaydi - SERVER_XATO bo'ladi.
 */
import type { Javob } from './t2-imzo';
import { turiNomi } from '../lib/imzo/turi';
import { tokenMi } from '../lib/imzo/yadro';
import { id, imzoNazoratTahlil, matn, obj, son, type EskiNusxa, type Kutayotgan, type KutTuri, type Nazorat, type X } from '../lib/imzo/nazorat';

export type { EskiNusxa, Kutayotgan, KutTuri, Nazorat };
export type Reja = 'aniq' | 'tanlash' | 'topilmadi';
export type QaytaReja = { turlar: { turi: string; soni: number }[] | null; qatorlar: { token: string; turi: string; nom: string | null; chiqarilgan: string | null; reja: Reja }[]; keyingi: number | null };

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
  const d = imzoNazoratTahlil(r.j, dan);
  return d ? { ok: true, ...d } : XATO;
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

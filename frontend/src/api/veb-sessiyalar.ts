/**
 * Veb sessiyalar klienti — mavjud `/api/sessiyalar` (qurilmalar ro'yxati bilan bir xil nuqta).
 *  GET  → { ok, sessiyalar, veb_sessiyalar? }   veb_sessiyalar yo'q = server yangilanmagan: UI eski ko'rinishda qoladi.
 *  POST → { amal: 'veb_bekor', id, operation_id } | { amal: 'veb_boshqalar_bekor', operation_id }
 * Javob API chegarasida tekshiriladi: kutilgan ro'yxat massiv bo'lmasa — null (UI yashirinadi), sahifa yiqilmaydi.
 */
export type VebSessiya = { id: string; brauzer: string | null; os: string | null; yaratildi: number; oxirgi_kirish: number | null; tugaydi: number; joriy: boolean };

export const VEB_SESSIYALAR_KALIT = ['veb-sessiyalar'] as const;

const son = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : null);

/** Tekshirilgan ro'yxat yoki null (server yangilanmagan / xato / kutilmagan shakl). */
export function vebRoyxatTekshir(j: unknown): VebSessiya[] | null {
  if (!j || typeof j !== 'object') return null;
  const o = j as { ok?: unknown; veb_sessiyalar?: unknown };
  if (o.ok !== true || !Array.isArray(o.veb_sessiyalar)) return null;
  const out: VebSessiya[] = [];
  for (const x of o.veb_sessiyalar) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const yaratildi = son(r.yaratildi); const tugaydi = son(r.tugaydi);
    if (typeof r.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(r.id) || yaratildi === null || tugaydi === null) continue;
    out.push({ id: r.id, brauzer: matn(r.brauzer), os: matn(r.os), yaratildi, oxirgi_kirish: son(r.oxirgi_kirish), tugaydi, joriy: r.joriy === true });
  }
  return out;
}

export async function vebSessiyalarOl(): Promise<VebSessiya[] | null> {
  try {
    const r = await fetch('/api/sessiyalar', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    return vebRoyxatTekshir(await r.json().catch(() => null));
  } catch { return null; }
}

export type VebAmalNatija = { ok: true; soni: number } | { ok: false; code: string };

async function amal(body: Record<string, unknown>): Promise<VebAmalNatija> {
  try {
    const r = await fetch('/api/sessiyalar', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, operation_id: crypto.randomUUID() }) });
    const j = await r.json().catch(() => null) as { ok?: unknown; code?: unknown; soni?: unknown } | null;
    if (j && j.ok === true) return { ok: true, soni: typeof j.soni === 'number' ? j.soni : 0 };
    return { ok: false, code: typeof j?.code === 'string' ? j.code : 'NOMA_LUM' };
  } catch { return { ok: false, code: 'TARMOQ' }; }
}

export const vebSessiyaYop = (id: string) => amal({ amal: 'veb_bekor', id });
export const vebBoshqalarniYop = () => amal({ amal: 'veb_boshqalar_bekor' });

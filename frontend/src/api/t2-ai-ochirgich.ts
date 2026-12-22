/**
 * t2-ai-ochirgich.ts — AI o'chirgich klienti (migratsiya 20270212010800). Shlyuz: /api/agent-ish (bolim=ai_holat, amal=ai_ochirgich_belgila).
 * kompaniyaId = null — PLATFORMA (faqat superadmin); aks holda shu kompaniya. Ruxsat serverda/bazada tekshiriladi.
 * Javob API chegarasida tekshiriladi: kutilgan shakl bo'lmasa (masalan migratsiya hali qo'llanmagan) — `ok:false`, ekran avvalgidek ishlaydi.
 * Bu yerda narx, USD yoki marja YO'Q.
 */
export type AiOchirgichYozuv = { vaqt: string; daraja: 'platforma' | 'kompaniya'; ochirilgan: boolean; sabab: string; kim: string | null };
export type AiOchirgichHolati = {
  aiOchiq: boolean;
  daraja: 'platforma' | 'kompaniya' | null;
  kimYoqadi: 'platforma_admini' | 'kompaniya_admini' | null;
  platformaOchirilgan: boolean;
  kompaniyaOchirilgan: boolean;
  tahrirMumkin: boolean;
  /** Faqat o'zgartira oladiganlarga: kim, qachon, nega o'chirgan. */
  tafsilot: { sabab: string | null; kim: string | null; vaqt: string | null };
  jurnal: AiOchirgichYozuv[];
};
export type AiOchirgichJavob<T> = { ok: true; natija: T } | { ok: false; error: string; code?: string };

const matnYoki = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Server javobini tekshiradi; shakl noto'g'ri bo'lsa null (chaqiruvchi «mavjud emas» deb hisoblaydi). */
export function aiOchirgichHolatiOqi(d: unknown): AiOchirgichHolati | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if (o.ok !== true || typeof o.ai_ochiq !== 'boolean' || !Array.isArray(o.jurnal)) return null;
  const t = (o.tafsilot && typeof o.tafsilot === 'object' ? o.tafsilot : {}) as Record<string, unknown>;
  const daraja = o.daraja === 'platforma' || o.daraja === 'kompaniya' ? o.daraja : null;
  const kim = o.kim_yoqadi === 'platforma_admini' || o.kim_yoqadi === 'kompaniya_admini' ? o.kim_yoqadi : null;
  const jurnal: AiOchirgichYozuv[] = [];
  for (const x of o.jurnal) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    if (typeof r.vaqt !== 'string' || typeof r.ochirilgan !== 'boolean' || (r.daraja !== 'platforma' && r.daraja !== 'kompaniya')) continue;
    jurnal.push({ vaqt: r.vaqt, daraja: r.daraja, ochirilgan: r.ochirilgan, sabab: matnYoki(r.sabab) ?? '', kim: matnYoki(r.kim) });
  }
  return {
    aiOchiq: o.ai_ochiq, daraja, kimYoqadi: kim,
    platformaOchirilgan: o.platforma_ochirilgan === true, kompaniyaOchirilgan: o.kompaniya_ochirilgan === true,
    tahrirMumkin: o.tahrir_mumkin === true,
    tafsilot: { sabab: matnYoki(t.sabab), kim: matnYoki(t.kim), vaqt: matnYoki(t.vaqt) },
    jurnal,
  };
}

async function chaqir(url: string, init?: RequestInit): Promise<unknown> {
  try {
    const r = await fetch(url, { credentials: 'same-origin', ...init });
    return JSON.parse(await r.text());
  } catch { return null; }
}

/** Holatni o'qiydi. O'qib bo'lmasa `ok:false` — chaqiruvchi AI yoqiq deb davom etadi (avvalgidek). */
export async function aiHolatOl(kompaniyaId: number | null): Promise<AiOchirgichJavob<AiOchirgichHolati>> {
  const q = new URLSearchParams({ bolim: 'ai_holat' });
  if (kompaniyaId != null) q.set('kompaniya_id', String(kompaniyaId));
  const d = await chaqir('/api/agent-ish?' + q.toString());
  const h = aiOchirgichHolatiOqi(d);
  if (h) return { ok: true, natija: h };
  const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
  return { ok: false, error: typeof o.error === 'string' ? o.error : 'AI o‘chirgich mavjud emas', code: typeof o.code === 'string' ? o.code : undefined };
}

/** O'chiradi/yoqadi. Sabab majburiy (≥5 belgi); `operationId` takror yuborishda ikki marta yozilmasligi uchun. */
export async function aiOchirgichBelgila(kompaniyaId: number | null, ochirilgan: boolean, sabab: string, operationId: string = crypto.randomUUID()): Promise<AiOchirgichJavob<{ ochirilgan: boolean }>> {
  const d = await chaqir('/api/agent-ish', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amal: 'ai_ochirgich_belgila', ...(kompaniyaId != null ? { kompaniya_id: kompaniyaId } : {}), ochirilgan, sabab, operation_id: operationId }) });
  const o = (d && typeof d === 'object' ? d : null) as Record<string, unknown> | null;
  if (o && o.ok === true && typeof o.ochirilgan === 'boolean') return { ok: true, natija: { ochirilgan: o.ochirilgan } };
  return { ok: false, error: typeof o?.error === 'string' ? o.error : 'Amal bajarilmadi', code: typeof o?.code === 'string' ? o.code : undefined };
}

/** P6/P7 klienti: avto grafik + cashflow. Shlyuz: /api/grafik (ruxsat va tomon granti bazada). */
import { grafikMalumot, type GrafikMalumot } from '../lib/grafik/reja';
import { qoralamaTekshir, type KalendarQoralama } from '../lib/kalendar-reja/qoralama';

type Xato = { ok: false; error: string; code?: string };

const XATOLAR: Record<string, string> = {
  VERSIYA_ESKI: 'Sozlama shu orada o‘zgargan — sahifani yangilab qayta urining.',
  RUXSAT_YOQ: 'Grafik sozlamasini o‘zgartirish huquqingiz yo‘q.',
  TOMON_RUXSAT_YOQ: 'Bu obyektning grafigini ko‘rishga ruxsat berilmagan.',
  AZO_EMAS: 'Siz bu kompaniyaning faol a’zosi emassiz.',
};
const xato = (j: { code?: string; error?: string } | null): Xato => ({ ok: false, code: j?.code, error: (j?.code && XATOLAR[j.code]) || j?.error || 'Amal bajarilmadi.' });

/** Grafik ma'lumotini oladi. `beruvchiKompaniyaId` berilsa - buyurtmachi (tomon) ko'rinishi. */
export async function grafikOl(kompaniyaId: number, obyektId: number, beruvchiKompaniyaId?: number | null): Promise<{ ok: true; malumot: GrafikMalumot } | Xato> {
  try {
    const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId), obyekt_id: String(obyektId), ...(beruvchiKompaniyaId ? { beruvchi_kompaniya_id: String(beruvchiKompaniyaId) } : {}) });
    const r = await fetch('/api/grafik?' + q.toString(), { credentials: 'same-origin' });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (!r.ok || !j) return xato(j as { code?: string; error?: string } | null);
    const m = grafikMalumot(j);
    return m ? { ok: true, malumot: m } : { ok: false, error: 'Server javobi noto‘g‘ri.' };
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

/* ── Kalendar reja (migratsiya 20270212011200; qo'llanmagan bo'lsa — `mavjud: false`, UI brauzer qoralamasida ishlaydi) ── */
export type KalendarServer =
  | { mavjud: false }
  | { mavjud: true; reja: KalendarQoralama | null; versiya: number | null; fakt: Map<number, number | null>; akt: Map<number, number | null> };

const sonYoki = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

/** Server javobini tekshiradi (rule 16: kutilgan ro'yxat massiv bo'lmasa — oddiy xato). */
export function kalendarJavobi(j: unknown): KalendarServer {
  if (!j || typeof j !== 'object' || Array.isArray(j) || (j as { ok?: unknown }).ok !== true) throw new Error('Server javobi noto‘g‘ri.');
  const o = j as Record<string, unknown>;
  if (!Array.isArray(o.ulush)) throw new Error('Server javobi noto‘g‘ri.');
  const fakt = new Map<number, number | null>(); const akt = new Map<number, number | null>();
  for (const u of o.ulush) {
    if (!u || typeof u !== 'object') continue;
    const r = u as Record<string, unknown>; const id = sonYoki(r.razdel_id);
    if (id == null || id <= 0) continue;
    fakt.set(id, sonYoki(r.fakt)); akt.set(id, sonYoki(r.akt));
  }
  const reja = o.reja == null ? null : qoralamaTekshir(o.reja);
  return { mavjud: true, reja, versiya: sonYoki(o.versiya), fakt, akt };
}

export async function kalendarOl(kompaniyaId: number, obyektId: number): Promise<{ ok: true; s: KalendarServer } | Xato> {
  try {
    const q = new URLSearchParams({ kompaniya_id: String(kompaniyaId), obyekt_id: String(obyektId), kalendar: '1' });
    const r = await fetch('/api/grafik?' + q.toString(), { credentials: 'same-origin' });
    const j = await r.json().catch(() => null) as Record<string, unknown> | null;
    if (j?.code === 'FUNKSIYA_YOQ') return { ok: true, s: { mavjud: false } };
    if (!r.ok || !j) return xato(j as { code?: string; error?: string } | null);
    if (j.ok === false) return xato(j as { code?: string; error?: string });
    return { ok: true, s: kalendarJavobi(j) };
  } catch (e) { return { ok: false, error: e instanceof Error && e.message ? e.message : 'Tarmoq xatosi' }; }
}

export async function kalendarSaqla(p: { kompaniyaId: number; obyektId: number; reja: KalendarQoralama; kutilganVersiya: number | null; operationId: string }): Promise<{ ok: true; versiya: number | null } | { ok: false; error: string; code?: string; mavjudEmas?: boolean }> {
  try {
    const r = await fetch('/api/grafik', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amal: 'kalendar', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, reja: p.reja, kutilgan_versiya: p.kutilganVersiya, operation_id: p.operationId }),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; versiya?: unknown; code?: string; error?: string } | null;
    if (j?.code === 'FUNKSIYA_YOQ') return { ok: false, error: 'Server funksiyasi hali qo‘llanmagan', code: 'FUNKSIYA_YOQ', mavjudEmas: true };
    return r.ok && j?.ok ? { ok: true, versiya: sonYoki(j.versiya) } : xato(j);
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

export type SozlamaYuk = {
  kompaniyaId: number; obyektId: number; razdelId: number;
  brigada?: number | null; smenaSoat?: number | null; boshlanishSana?: string | null; kun?: number | null;
  kutilganVersiya?: number | null; tozala?: boolean;
};

/** Override saqlaydi (razdelId 0 = obyekt sukutlari). */
export async function grafikSozlamaSaqla(p: SozlamaYuk): Promise<{ ok: true; versiya: number | null } | Xato> {
  try {
    const r = await fetch('/api/grafik', {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amal: 'sozlama', kompaniya_id: p.kompaniyaId, obyekt_id: p.obyektId, razdel_id: p.razdelId, brigada: p.brigada ?? null, smena_soat: p.smenaSoat ?? null,
        boshlanish_sana: p.boshlanishSana ?? null, kun: p.kun ?? null, kutilgan_versiya: p.kutilganVersiya ?? null, tozala: p.tozala === true }),
    });
    const j = await r.json().catch(() => null) as { ok?: boolean; versiya?: number | null; code?: string; error?: string } | null;
    return r.ok && j?.ok ? { ok: true, versiya: j.versiya ?? null } : xato(j);
  } catch { return { ok: false, error: 'Tarmoq xatosi' }; }
}

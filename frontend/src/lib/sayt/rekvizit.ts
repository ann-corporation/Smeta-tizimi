/**
 * Kompaniya rekvizitlari va aloqa — YAGONA manba: `public/kompaniya-rekvizit.json` (statik sahifalar `public/sayt.js` orqali o'sha faylni o'qiydi).
 * Landing (PublicEntry) pastki qismi SHU fayldan quriladi (build vaqtida import: qo'shimcha so'rov yo'q). Shaxsiy ma'lumot yig'ilmaydi:
 * «Demo so'rash» — Telegram yoki mailto havolasi.
 */
import konfig from '../../../public/kompaniya-rekvizit.json';

export type Rekvizit = {
  tasdiqlangan: boolean;
  aloqa: { telefon: string | null; telegram: string | null; email: string | null };
  demo: { kanal: 'telegram' | 'email'; matn: { uz: string; ru: string } };
};

const BOSH_DEMO = { uz: "Salom! QURAI demosini ko'rsatishni so'rayman.", ru: 'Здравствуйте! Хочу запросить демонстрацию QURAI.' };
const matn = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x.trim() : null);

export function rekvizitParse(x: unknown): Rekvizit | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  const a = (o.aloqa && typeof o.aloqa === 'object' ? o.aloqa : {}) as Record<string, unknown>;
  const d = (o.demo && typeof o.demo === 'object' ? o.demo : {}) as Record<string, unknown>;
  const m = (d.matn && typeof d.matn === 'object' ? d.matn : {}) as Record<string, unknown>;
  return {
    tasdiqlangan: o.tasdiqlangan === true,
    aloqa: { telefon: matn(a.telefon), telegram: matn(a.telegram)?.replace(/^@/, '') ?? null, email: matn(a.email) },
    demo: { kanal: d.kanal === 'email' ? 'email' : 'telegram', matn: { uz: matn(m.uz) ?? BOSH_DEMO.uz, ru: matn(m.ru) ?? BOSH_DEMO.ru } },
  };
}

/** Joriy konfig (public/kompaniya-rekvizit.json). Fayl buzuq bo'lsa — aloqasiz bo'sh holat (footer havolasiz qoladi, sahifa yiqilmaydi). */
export const REKVIZIT: Rekvizit = rekvizitParse(konfig) ?? { tasdiqlangan: false, aloqa: { telefon: null, telegram: null, email: null }, demo: { kanal: 'telegram', matn: BOSH_DEMO } };

/** «Demo so'rash» havolasi: konfigdagi kanal bo'yicha Telegram yoki mailto; ma'lumot bo'lmasa null. */
export function demoHavola(r: Rekvizit, til: string): string | null {
  const m = til === 'ru' ? r.demo.matn.ru : r.demo.matn.uz;
  if (r.demo.kanal === 'email' && r.aloqa.email) return `mailto:${r.aloqa.email}?subject=${encodeURIComponent('QURAI demo')}&body=${encodeURIComponent(m)}`;
  if (r.aloqa.telegram) return `https://t.me/${r.aloqa.telegram}?text=${encodeURIComponent(m)}`;
  return null;
}

export const telefonFormat = (t: string): string => {
  const d = t.replace(/\D/g, '');
  return d.length === 12 ? `+${d.slice(0, 3)} ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}` : t;
};

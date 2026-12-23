/**
 * Suhbatdagi «@Jarvis» savollarining javoblari. Javob suhbatga YOZILMAYDI: u so'ragan odamning o'z huquqi bilan hisoblanadi va faqat uning ekranida turadi
 * (guruhda huquqi kam odam ham bor — summa sizib chiqmasin). Boshqa a'zo shu savolni o'z huquqi bilan qayta so'raydi.
 * Saqlash — faqat varaq xotirasida, kalitda foydalanuvchi id: qurilmaga summa yozilmaydi.
 */
import { useSyncExternalStore } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { t } from '../../i18n/til';
import { kasbSavolOqim, type KasbYakun } from '../../api/t2-agent-ish';
import { obyektlarKeshdan } from '../../api/t2-obyektlar-kesh';
import { umumiyKontekst } from '../../lib/jarvis/sahifa-kontekst';
import { suhbatApi } from '../api';
import type { KartaHavola } from '../holat';
import { hujjatSahifasi, qamrovTop, type ObyektNomi, type QamrovManba } from './chaqiruv';

export type Qamrov = { obyektlar: ObyektNomi[]; obyekt: ObyektNomi | null; manba: QamrovManba | null; xato: boolean };
export type JarvisJavob = { savol: string; obyekt: string | null } & (
  | { holat: 'kutilmoqda'; qadam: string | null; matn: string }
  | { holat: 'tayyor'; matn: string; yakun: KasbYakun; kompaniyaId: number }
  | { holat: 'xato'; yakun: KasbYakun });

/* ---------- Obyektni topish ---------- */
const tanlovKaliti = (men: number | null, suhbat: string) => `suhbat-jarvis-obyekt:${men ?? 0}:${suhbat}`;
/** null — «butun kompaniya bo'yicha» (0 bo'lib saqlanadi: suhbat keyin o'zi topgan obyektga qaytib ketmasin). */
export function obyektTanla(men: number | null, suhbat: string, id: number | null): void {
  try { localStorage.setItem(tanlovKaliti(men, suhbat), String(id ?? 0)); } catch { /* xotira yopiq */ }
}
const musbat = (x: unknown): number | null => { const n = Number(x); return x != null && x !== '' && Number.isSafeInteger(n) && n > 0 ? n : null; };
const tanlangan = (men: number | null, suhbat: string): number | null => { try { const x = localStorage.getItem(tanlovKaliti(men, suhbat)); return x === '0' ? 0 : musbat(x); } catch { return null; } };

/** Suhbat obyektga bog'langanmi (/api/suhbat-bog). Server bu yo'lni hali bilmasa — null, keyingi usul ishlaydi. */
let bogYoq = false;
async function bogliqObyekt(kompaniyaId: number, suhbat: string): Promise<number | null> {
  if (bogYoq) return null;
  try {
    const r = await fetch('/api/suhbat-bog', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amal: 'royxat', kompaniya_id: kompaniyaId, suhbatlar: [suhbat] }), signal: AbortSignal.timeout(8000) });
    if (r.status === 404 || r.status === 405) { bogYoq = true; return null; }
    const j = (await r.json().catch(() => null)) as { ok?: unknown; boglar?: unknown } | null;
    const b = j?.ok === true && Array.isArray(j.boglar) ? (j.boglar as { suhbat?: unknown; obyekt_id?: unknown }[]).find((x) => x?.suhbat === suhbat) : null;
    return musbat(b?.obyekt_id);
  } catch { return null; }
}
export type QamrovSorov = { qc: QueryClient | null; men: number | null; kompaniyaId: number; suhbat: string; guruhNomi: string | null; javobKarta: KartaHavola | null; kartalar: KartaHavola[] };
export async function qamrovAniqla(s: QamrovSorov): Promise<Qamrov> {
  const havolalar = [...(s.javobKarta ? [s.javobKarta] : []), ...s.kartalar].filter((k, i, a) => a.findIndex((z) => z.jadval === k.jadval && z.id === k.id) === i).slice(0, 10);
  const [r, bogliq, k] = await Promise.all([obyektlarKeshdan(s.qc, s.kompaniyaId), bogliqObyekt(s.kompaniyaId, s.suhbat), havolalar.length ? suhbatApi.kartalar(havolalar) : null]);
  const obyektlar = (Array.isArray(r.qatorlar) ? r.qatorlar : []).map((o) => ({ ...o, id: Number(o.id), nom: o.nom ?? null }));
  const kartalar = k?.ok && Array.isArray(k.kartalar) ? k.kartalar : [];
  const karta = havolalar.map((h) => kartalar.find((x) => x.jadval === h.jadval && x.id === h.id && x.ochiq && musbat(x.obyekt_id))).find(Boolean);
  // Javob berilgan hujjat aniq obyektga tegishli: u qo'lda tanlangandan ham ustun
  const javobniki = s.javobKarta && karta && karta.jadval === s.javobKarta.jadval && karta.id === s.javobKarta.id ? musbat(karta.obyekt_id) : null;
  const q = qamrovTop({ obyektlar, bogliq, hujjat: musbat(karta?.obyekt_id), tanlangan: javobniki ?? tanlangan(s.men, s.suhbat), guruhNomi: s.guruhNomi });
  return { obyektlar, obyekt: q?.obyekt ?? null, manba: javobniki && q ? 'hujjat' : q?.manba ?? null, xato: !r.ok };
}

/* ---------- Javoblar ---------- */
const kesh = new Map<string, JarvisJavob>();
const tinglovchi = new Set<() => void>();
const qoy = (k: string, j: JarvisJavob) => { kesh.set(k, j); for (const f of tinglovchi) f(); };
export const javobKaliti = (men: number | null, suhbat: string, klientId: string) => `${men ?? 0}|${suhbat}|${klientId}`;
export function javoblarniTozala(): void { kesh.clear(); bogYoq = false; }
export const useJarvisJavob = (kalit: string): JarvisJavob | undefined =>
  useSyncExternalStore((f) => { tinglovchi.add(f); return () => { tinglovchi.delete(f); }; }, () => kesh.get(kalit), () => undefined);

/** Shu odamning shu suhbatdagi oldingi savol-javoblari («shu akt», «ikkinchisi» kabi davomi uchun). */
function oldingilar(men: number | null, suhbat: string) {
  return [...kesh].filter(([k, j]) => k.startsWith(`${men ?? 0}|${suhbat}|`) && j.holat === 'tayyor').map(([, j]) => j as Extract<JarvisJavob, { holat: 'tayyor' }>).slice(-3);
}

export type JarvisSorov = Omit<QamrovSorov, 'kompaniyaId'> & { klientId: string; savol: string; kompaniyaId: number | null; chatXabar: string | null };
/** Savolni mavjud yordamchi shlyuziga yuboradi (/api/agent-ish, kasb_savol): huquq, limit va token hisobi o'sha yerda. Faqat o'qish. */
export async function jarvisSora(s: JarvisSorov): Promise<void> {
  const kalit = javobKaliti(s.men, s.suhbat, s.klientId);
  if (kesh.get(kalit)?.holat === 'kutilmoqda') return;
  const { kompaniyaId } = s;
  if (kompaniyaId == null) { qoy(kalit, { savol: s.savol, obyekt: null, holat: 'xato', yakun: { ok: false, error: t('Avval kompaniyani tanlang.') } }); return; }
  let holat: Extract<JarvisJavob, { holat: 'kutilmoqda' }> = { savol: s.savol, obyekt: null, holat: 'kutilmoqda', qadam: null, matn: '' };
  const yangila = (q: Partial<typeof holat>) => { holat = { ...holat, ...q }; qoy(kalit, holat); };
  yangila({});
  try {
    const { obyekt } = await qamrovAniqla({ ...s, kompaniyaId });
    yangila({ obyekt: obyekt?.nom ?? null });
    const sahifa = hujjatSahifasi(s.javobKarta, obyekt?.id ?? null);
    const oldin = oldingilar(s.men, s.suhbat);
    const yakun = await kasbSavolOqim(kompaniyaId, s.savol, {
      sahifa: sahifa.pathname, obyektId: obyekt?.id ?? null, obyektNomi: obyekt?.nom ?? null, aktId: sahifa.aktId,
      sahifaKontekst: umumiyKontekst({ kompaniyaId, pathname: sahifa.pathname, search: sahifa.search, obyektId: obyekt?.id ?? null }),
      faqatOqish: true, chatXabar: s.chatXabar,
      tarix: oldin.flatMap((j) => [{ rol: 'user' as const, matn: j.savol }, { rol: 'assistant' as const, matn: j.matn.slice(0, 1500) }]),
      ctx: oldin.at(-1)?.yakun.ctx ?? null,
      qadam: (q) => yangila({ qadam: q.matn }), matn: (jami) => yangila({ matn: jami }),
    });
    const matn = typeof yakun.javob === 'string' ? yakun.javob.trim() : '';
    qoy(kalit, yakun.ok && matn ? { savol: s.savol, obyekt: holat.obyekt, holat: 'tayyor', matn, yakun, kompaniyaId } : { savol: s.savol, obyekt: holat.obyekt, holat: 'xato', yakun });
  } catch (e) {
    qoy(kalit, { savol: s.savol, obyekt: holat.obyekt, holat: 'xato', yakun: { ok: false, error: e instanceof Error ? e.message : String(e) } });
  }
}

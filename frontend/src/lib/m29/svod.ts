/**
 * M-29 kompaniya svodi: obyektning har oyi uchun bitta qator. TOZA modul, yangi formula yo'q — hammasi `m29Hisobla` natijasidan.
 * Asos — SHU OYning o'zi (norma, chiqim, farq); boshidan beri yig'indi yonida. Noma'lum — null (0 emas).
 */
import type { M29DavrHolati } from '../../api/t2-m29';
import { m29PulKesim } from '../m29-korinish';
import type { KatKesim } from '../ustamali-summa';
import { m29Hisobla, type M29Kirish, type M29Natija } from './index';

export type M29OyXulosa = {
  davr: string;
  /** Shu oyda normasi yoki ombor harakati bor materiallar. */
  materialSoni: number;
  /** Shu oyda normadan oshgan / tejalgan (smeta narxida, ustamasiz, QQS siz). */
  ortiqchaOy: number; tejashOy: number; ortiqchaKesim: KatKesim; tejashKesim: KatKesim;
  ortiqchaJami: number; tejashJami: number;
  ortiqchaSoni: number;
  /** Farqi bor, narxi noma'lum — summaga kirmagan. */
  narxsizSoni: number;
  /** Oy normasi bor, haqiqiy sarfi noma'lum. */
  faktYoqSoni: number;
  /** Ortiqcha sarf bor, sabab yozilmagan; null — sabablar o'qilmagan. */
  sababsizSoni: number | null;
  /** Smetada yo'q, shu oyda chiqarilgan material. */
  smetadaYoqSoni: number;
  f2Tasdiq: number; f2Qoralama: number;
  /** Spisaniya va M-29 bajarilishi; null — o'qilmagan. */
  holat: { spisaniya: string | null; bajarildi: boolean } | null;
};

const EPS = 1e-9;

export function m29OyXulosa(n: M29Natija, kirish: M29Kirish, davrlar: readonly M29DavrHolati[] | null): M29OyXulosa {
  const mats = n.guruhlar.flatMap((g) => g.materiallar);
  const oyda = mats.filter((m) => Math.abs(m.normaOy) > EPS || [m.balans?.kirim, m.balans?.chiqim, m.balans?.kochKirim, m.balans?.kochChiqim].some((x) => Math.abs(x ?? 0) > EPS));
  const aktlar = new Map<string, boolean>();
  for (const f of kirish.f2) if (f.oy.slice(0, 7) === n.davr && f.akt_holat !== 'bekor') aktlar.set(String(f.akt_id ?? `${f.oy}|${f.akt_holat}`), f.akt_holat === 'tasdiqlangan');
  const tasdiq = [...aktlar.values()].filter(Boolean).length;
  const h = davrlar?.find((d) => d.davr === n.davr);
  return {
    davr: n.davr, materialSoni: oyda.length,
    ortiqchaOy: n.jami.ortiqchaOy ?? 0, tejashOy: n.jami.tejashOy ?? 0, ortiqchaKesim: m29PulKesim(n, 'ortiqcha', 'oy'), tejashKesim: m29PulKesim(n, 'tejash', 'oy'),
    ortiqchaJami: n.jami.ortiqchaSumma, tejashJami: n.jami.tejashSumma,
    ortiqchaSoni: oyda.filter((m) => (m.farqOy ?? 0) > EPS).length,
    narxsizSoni: oyda.filter((m) => m.farqOy != null && Math.abs(m.farqOy) > EPS && m.farqSummaOy == null).length,
    faktYoqSoni: oyda.filter((m) => Math.abs(m.normaOy) > EPS && m.farqOy == null).length,
    sababsizSoni: kirish.sabablar == null ? null : oyda.filter((m) => (m.farqOy ?? 0) > EPS && !m.sabab).length,
    smetadaYoqSoni: n.smetadaYoq.filter((s) => s.chiqimOy > EPS).length,
    f2Tasdiq: tasdiq, f2Qoralama: aktlar.size - tasdiq,
    holat: davrlar == null ? null : { spisaniya: h?.spisaniya ?? null, bajarildi: h?.bajarildi ?? false },
  };
}

/** Obyektning HAMMA oylari (bitta o'qishdan): oy almashtirilsa qayta yuklanmaydi. Oylar orasida brauzerga navbat beriladi. */
export async function m29OyXulosalari(kirish: M29Kirish, oylar: readonly string[], davrlar: readonly M29DavrHolati[] | null): Promise<Record<string, M29OyXulosa>> {
  const out: Record<string, M29OyXulosa> = {};
  for (const oy of oylar) {
    out[oy] = m29OyXulosa(m29Hisobla(kirish, oy), kirish, davrlar);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

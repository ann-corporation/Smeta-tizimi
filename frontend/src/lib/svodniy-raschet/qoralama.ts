/**
 * svodniy-raschet/qoralama.ts — ССР qoralamasi (faqat brauzer xotirasi, shartnoma bo'yicha; migratsiya va server yo'q).
 * Defekt aktidagi qoralama bilan bir xil usul. Saqlanadi: obyektlar tanlovi, qo'lda belgilangan boblar, smeta raqamlari,
 * 8–12 boblar va zaxira foiz/summasi, QQS stavkasi (qo'lda berilsa), sarlavha maydonlari.
 */
import type { OmborLike } from '../hujjat-aylanish/defekt';
import type { SsrKiritma } from './hisob';

export type SsrQoralama = {
  /** null — shartnomadagi hamma obyekt. */
  tanlangan: number[] | null;
  qoldaBob: Record<number, number>;
  smetaRaqam: Record<number, string>;
  qoshimcha: Record<string, SsrKiritma | null>;
  qqsFoiz: number | null;
  /** Sarlavha maydonlari (obyekt, zakazchik, pudratchi, shartnoma, raqam, sana …). */
  q: Record<string, string>;
};

export const BOSH_QORALAMA: SsrQoralama = { tanlangan: null, qoldaBob: {}, smetaRaqam: {}, qoshimcha: {}, qqsFoiz: null, q: {} };

/** `shartnomaId` 0 — «obyektlarni o'zim tanlayman» rejimi. */
export const ssrKalit = (kompaniyaId: number, shartnomaId: number) => `ssr-qoralama:${kompaniyaId}:${shartnomaId}`;

const obyektmi = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const sonmi = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

export function ssrQoralamaOl(ombor: OmborLike | null | undefined, kompaniyaId: number, shartnomaId: number): SsrQoralama {
  try {
    const x: unknown = JSON.parse(ombor?.getItem(ssrKalit(kompaniyaId, shartnomaId)) || 'null');
    if (!obyektmi(x)) return { ...BOSH_QORALAMA, qoldaBob: {}, smetaRaqam: {}, qoshimcha: {}, q: {} };
    const bob: Record<number, number> = {};
    if (obyektmi(x.qoldaBob)) for (const [k, v] of Object.entries(x.qoldaBob)) if (sonmi(v) && v >= 1 && v <= 7 && Number.isInteger(Number(k))) bob[Number(k)] = v;
    const raqam: Record<number, string> = {};
    if (obyektmi(x.smetaRaqam)) for (const [k, v] of Object.entries(x.smetaRaqam)) if (typeof v === 'string' && Number.isInteger(Number(k))) raqam[Number(k)] = v;
    const qosh: Record<string, SsrKiritma | null> = {};
    if (obyektmi(x.qoshimcha)) for (const [k, v] of Object.entries(x.qoshimcha)) {
      if (obyektmi(v) && (v.rejim === 'foiz' || v.rejim === 'summa') && (v.qiymat == null || sonmi(v.qiymat))) qosh[k] = { rejim: v.rejim, qiymat: (v.qiymat as number | null) ?? null };
    }
    const q: Record<string, string> = {};
    if (obyektmi(x.q)) for (const [k, v] of Object.entries(x.q)) if (typeof v === 'string') q[k] = v;
    return {
      tanlangan: Array.isArray(x.tanlangan) ? x.tanlangan.filter((i): i is number => sonmi(i)) : null,
      qoldaBob: bob, smetaRaqam: raqam, qoshimcha: qosh, qqsFoiz: sonmi(x.qqsFoiz) ? x.qqsFoiz : null, q,
    };
  } catch { return { ...BOSH_QORALAMA, qoldaBob: {}, smetaRaqam: {}, qoshimcha: {}, q: {} }; }
}

export function ssrQoralamaYoz(ombor: OmborLike | null | undefined, kompaniyaId: number, shartnomaId: number, d: SsrQoralama): void {
  try { ombor?.setItem(ssrKalit(kompaniyaId, shartnomaId), JSON.stringify(d)); } catch { /* xotira yopiq — faqat shu sessiya */ }
}

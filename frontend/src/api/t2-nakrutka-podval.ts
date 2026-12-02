/**
 * t2-nakrutka-podval.ts — nakrutka podval konstruktori (egasi Q6, 2026-10-01).
 * Migratsiya: 20261105110000_t2_nakrutka_podval_v1. Tuzilma: lib/nakrutka-konstruktor.ts.
 *
 * Hal qilish tartibi (hujjatlar va sahifalar shu funksiyadan oladi — BITTA manba):
 *   obyekt podvali → shartnoma podvali → kompaniya podvali → null (standart kaskad, koeffitsientlardan).
 */
import { sbOqi } from './supabase';
import { birlash } from './birlash';
import { ustamaOzgardi } from '../umumiy/ui/ustama-kesh';
import type { Podval, PodvalQator } from '../lib/nakrutka-konstruktor';
import { serverCatsdan } from '../lib/hisob-yadro';

export type PodvalYozuv = {
  id: number; kompaniya_id: number; obyekt_id: number | null; obyekt: string | null;
  shartnoma_id: number | null; shartnoma: string | null;
  nom: string; qatorlar: PodvalQator[]; versiya: number; kim: string | null;
  yaratildi: string; yangilandi: string;
};

export type PodvalDoira = { obyektId?: number | null; shartnomaId?: number | null };

export function sbPodvallarOl(kompaniyaId: number) {
  return birlash('podvallar:' + kompaniyaId, () => sbOqi<PodvalYozuv>({ jadval: 't2_nakrutka_podval_royxat', filtr: 'kompaniya_id=eq.' + kompaniyaId, tartib: 'yangilandi.desc', limit: 500 }));
}

/** Doira bo'yicha amaldagi podval (maxsus bo'lmasa — null, ya'ni standart). */
export function podvalTanla(royxat: readonly PodvalYozuv[], d: PodvalDoira): PodvalYozuv | null {
  if (d.obyektId) { const o = royxat.find((p) => p.obyekt_id === d.obyektId); if (o) return o; }
  if (d.shartnomaId) { const s = royxat.find((p) => p.shartnoma_id === d.shartnomaId && p.obyekt_id == null); if (s) return s; }
  return royxat.find((p) => p.obyekt_id == null && p.shartnoma_id == null) ?? null;
}

/** Amaldagi maxsus podval (hujjat eksportlari uchun): null — standart kaskad. */
export async function amaldagiPodval(kompaniyaId: number, d: PodvalDoira): Promise<Podval | null> {
  const r = await sbPodvallarOl(kompaniyaId);
  const p = r.ok ? podvalTanla(r.qatorlar ?? [], d) : null;
  return p ? { versiya: 1, nom: p.nom, qatorlar: p.qatorlar } : null;
}

type Natija = { ok: boolean; error?: string; code?: string; sabab?: string; id?: number; versiya?: number; bordagi_versiya?: number };

async function yoz(yuk: Record<string, unknown>): Promise<Natija> {
  try {
    const r = await fetch('/api/sb-yoz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(yuk) });
    const natija = (await r.json()) as Natija;
    if (natija?.ok) ustamaOzgardi();
    return natija;
  } catch (e) {
    return { ok: false, error: 'Tarmoq: ' + (e instanceof Error ? e.message : String(e)) };
  }
}

export function sbPodvalSaqla(p: { kompaniyaId: number; doira: PodvalDoira; nom: string; qatorlar: PodvalQator[]; id?: number; kutilganVersiya?: number; operationId?: string }) {
  return yoz({
    amal: 'nakrutka_podval_saqla', kompaniya_id: p.kompaniyaId, obyekt_id: p.doira.obyektId ?? null, shartnoma_id: p.doira.shartnomaId ?? null,
    nom: p.nom, qatorlar: p.qatorlar, id: p.id, kutilgan_versiya: p.kutilganVersiya, operation_id: p.operationId,
  });
}

/** Maxsus podvalni o'chirish (faolsizlantirish) — doira standartga qaytadi, tarix saqlanadi. */
export function sbPodvalOchir(kompaniyaId: number, id: number, kutilganVersiya: number) {
  return yoz({ amal: 'nakrutka_podval_ochir', kompaniya_id: kompaniyaId, id, kutilgan_versiya: kutilganVersiya });
}

/** Podval o'qish natijasi: `podval: null` — maxsus podval HAQIQATAN yo'q (standart); `ok: false` — o'qilmadi. */
export type PodvalOqish = { ok: true; podval: Podval | null } | { ok: false; xato: string };

/**
 * Hujjat eksporti uchun podval: «yo'q» va «o'qilmadi» farqlanadi (jim standartga tushilmaydi). Server
 * `nakrutka_podval_id` ko'rsatgan bo'lsa-yu, ro'yxatda topilmasa — ham `ok: false` (eksport bloklanadi).
 */
export async function obyektPodvaliOqi(kompaniyaId: number | null | undefined, obyektId: number, shartnomaId?: number | null, kutilganId?: number | null): Promise<PodvalOqish> {
  if (!kompaniyaId) return { ok: false, xato: 'kompaniya tanlanmagan — podval o‘qilmadi' };
  try {
    const r = await sbPodvallarOl(kompaniyaId);
    if (!r.ok || (r as { toliq?: boolean }).toliq === false || !Array.isArray(r.qatorlar)) return { ok: false, xato: 'nakrutka podvali o‘qilmadi' };
    const p = podvalTanla(r.qatorlar, { obyektId, shartnomaId: shartnomaId ?? null });
    if (kutilganId != null && !r.qatorlar.some((x) => x.id === kutilganId)) return { ok: false, xato: `server ko‘rsatgan podval (№${kutilganId}) o‘qilmadi` };
    return { ok: true, podval: p ? { versiya: 1, nom: p.nom, qatorlar: p.qatorlar } : null };
  } catch {
    return { ok: false, xato: 'nakrutka podvali o‘qilmadi (tarmoq xatosi)' };
  }
}

/**
 * Eksport darvozasi (pure): ustama (nakrutka) javobi va podval o'qishi muvaffaqiyatli bo'lmasa — aniq sabab, aks holda null.
 * Hujjat jimgina standart podval yoki ustamasiz chiqarilmaydi.
 */
export function ustamaKontekstXatosi(nk: { ok: boolean; error?: string; code?: string } | null | undefined, podval: PodvalOqish | null | undefined): string | null {
  if (!nk) return 'ustama (nakrutka) ma’lumoti o‘qilmadi';
  if (!nk.ok) return `ustama (nakrutka) ma’lumoti o‘qilmadi${nk.error || nk.code ? ` (${nk.error || nk.code})` : ''}`;
  if (!podval) return 'nakrutka podvali hali o‘qilmagan';
  if (!podval.ok) return podval.xato;
  return null;
}

/** Hujjat yasashdan oldin: obyekt uchun amaldagi maxsus podval (xato bo'lsa — null, standart). Eksportlar — `obyektPodvaliOqi`. */
export async function obyektPodvali(kompaniyaId: number | null | undefined, obyektId: number, shartnomaId?: number | null): Promise<Podval | null> {
  if (!kompaniyaId) return null;
  try { return await amaldagiPodval(kompaniyaId, { obyektId, shartnomaId: shartnomaId ?? null }); } catch { return null; }
}

/** Server kategoriya bucketi (МАТ = МАТ+КАБ+М/К+БЕЗ СКЛАД) → konstruktor kategoriyalari. */
/** Server `cats` → kategoriyalar (yadro `serverCatsdan`). */
export const serverCatsKatga = serverCatsdan;

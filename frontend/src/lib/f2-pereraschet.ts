/**
 * PERERASCHET — BITTA F2 hujjat (egasi 2026-11-03): tepada avval olingan F2 lar minus bloklar (har biri O'Z hujjat podvali bilan),
 * pastda yangi smeta/fakt qatorlari (smeta podvali bilan); jami = yangi − eski. Bu modul faqat guruhlaydi va yadroga beradi
 * (`f2Baholash`); pul arifmetikasi `hisob-yadro` da. Storno qatori bloki: `raw_snapshot.stornoOf` = manba akt id (SQL `t2_akt_podval.blok`).
 */
import { qosh as qoshA } from './hisob-yadro/yaxlit';
import { bosKesim, f2Baholash, kesimgaQosh, trChiqaradimi, yaxlit2, type AktImzoJami, type AktPodvalNk, type F2Baho, type F2Blok, type HisobKirish, type Kesim } from './hisob-yadro';
import { STORNO_MANBA } from './f2-storno';
import { mashinistMehnati } from './narx-bildirishnoma';
import { daraxtTartibida, smetaDaraxtTartibi } from './f2-tayyor';

export type PereraschetAktQator = {
  qator_id: number;
  hajm?: number | string | null;
  certified_quantity?: number | string | null;
  certified_unit_price?: number | string | null;
  certified_amount?: number | string | null;
  raw_snapshot?: unknown;
};

/** Smeta qatorining hujjat uchun maydonlari. */
export type PereraschetSmetaQator = { id: number; kod?: string | null; nom?: string | null; birlik?: string | null; kat?: string | null; tur?: string | null; ota_id?: number | null; tartib?: number | null; transport_usul?: string | null };

export type PereraschetBlokQator = {
  qatorId: number; kod: string | null; nom: string; birlik: string | null; kat: string | null; tur: string;
  hajm: number | null; narx: number | null; summa: number | null;
  /** Transport-% bazasidan chiqaradigan usul (tkm / narx_ichida / ish); boshqasida maydon yo'q. */
  trUsul?: string;
};

export type PereraschetBlok = {
  manbaAktId: number;
  raqam: string | null;
  qatorlar: PereraschetBlokQator[];
  kesim: Kesim;
  /** Σ minus summa (faqat ma'lum summalar). */
  jami: number;
  /** Summasi noma'lum qatorlar soni (NULL ≠ 0). */
  nomalum: number;
};

const son = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/** Storno bloki manba akt id (qator `raw_snapshot.stornoOf`); storno emas — null. */
export function stornoManbaId(x: { raw_snapshot?: unknown }): number | null {
  const s = x.raw_snapshot as { source?: unknown; stornoOf?: unknown } | null | undefined;
  if (!s || typeof s !== 'object' || s.source !== STORNO_MANBA) return null;
  const id = Number(s.stornoOf);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Aktning storno qatorlarini manba akt bo'yicha bloklarga ajratadi (bloklar tartibi: manba akt id ning birinchi uchrashuvi).
 * Blok ichidagi qatorlar MANBA F2 tuzilmasida: smeta daraxti tartibi (rz → bl → uning rs/mat; `smetaDaraxtTartibi`, f2Qur bilan bir xil) —
 * DB qaytargan tasodifiy id tartibi emas. Smetada topilmagan qatorlar blok oxirida asl tartibda.
 */
export function pereraschetBloklari(
  aktQatorlar: readonly PereraschetAktQator[], smeta: ReadonlyMap<number, PereraschetSmetaQator>, raqamlar: ReadonlyMap<number, string | null> = new Map(),
): PereraschetBlok[] {
  const bloklar = new Map<number, PereraschetBlok>();
  for (const x of aktQatorlar) {
    const manba = stornoManbaId(x);
    if (manba == null) continue;
    const b = bloklar.get(manba) ?? { manbaAktId: manba, raqam: raqamlar.get(manba) ?? null, qatorlar: [], kesim: bosKesim(), jami: 0, nomalum: 0 };
    const sq = smeta.get(x.qator_id);
    const summa = son(x.certified_amount);
    const usul = sq?.transport_usul && trChiqaradimi(sq.transport_usul) ? sq.transport_usul : null;
    b.qatorlar.push({
      qatorId: x.qator_id, kod: sq?.kod ?? null, nom: sq?.nom || `#${x.qator_id}`, birlik: sq?.birlik ?? null, kat: sq?.kat ?? null, tur: sq?.tur ?? 'rs',
      hajm: son(x.certified_quantity) ?? son(x.hajm), narx: son(x.certified_unit_price), summa, ...(usul ? { trUsul: usul } : {}),
    });
    // Transport usuli yangi blok (`katKesimYigish`) va server (`tr_ex_*`) bilan bir xil: % bazasidan storno ham chiqariladi.
    kesimgaQosh(b.kesim, sq?.kat, summa, false, usul);
    // Audit M1: ish (bl) puli resurslarida, mashinist mehnati — mashina-soatda: «summa noma'lum» sanalmaydi.
    if (summa == null) { if ((sq?.tur ?? 'rs') !== 'bl' && !mashinistMehnati({ nom: sq?.nom ?? null } as Parameters<typeof mashinistMehnati>[0])) b.nomalum++; } else b.jami = qoshA(b.jami, summa);
    bloklar.set(manba, b);
  }
  const tartib = smetaDaraxtTartibi(smeta.values());
  for (const b of bloklar.values()) {
    b.qatorlar = daraxtTartibida(b.qatorlar, (q) => q.qatorId, tartib);
    b.jami = yaxlit2(b.jami); // faqat ko'rsatish; pul jami yadro f2Baholash dan
  }
  return [...bloklar.values()];
}

/**
 * Saqlangan pereraschet aktining «yangi» qatorlari: storno bloki qatorlari BITTADAN chiqariladi (qator_id bo'yicha butunlay emas) —
 * bir smeta qatori storno blokida (minus) va yangi blokda (plyus) bir vaqtda bo'la oladi. Juftlik: shu qator_id, avval aynan
 * shu hajmli nusxa. Asl tartib saqlanadi.
 */
export function stornosizQatorlar<T extends { id: number; hajm: number }>(qatorlar: readonly T[], bloklar: readonly PereraschetBlok[]): T[] {
  const olinadi = new Set<number>();
  for (const q of bloklar.flatMap((b) => b.qatorlar)) {
    const mos = (x: T, i: number) => !olinadi.has(i) && x.id === q.qatorId;
    let i = qatorlar.findIndex((x, j) => mos(x, j) && q.hajm != null && Math.abs(x.hajm - q.hajm) < 1e-9);
    if (i < 0) i = qatorlar.findIndex(mos);
    if (i >= 0) olinadi.add(i);
  }
  return qatorlar.filter((_, i) => !olinadi.has(i));
}

export type PereraschetBaho = {
  /** Har blok o'z podvali bilan (eski, minus). */
  bloklar: Array<{ blok: PereraschetBlok; hujjatPodvali: boolean; baho: F2Baho }>;
  /** Barcha eski bloklar (minus). null — blok yo'q. */
  eski: F2Baho | null;
  /** Yangi qatorlar (smeta podvali). null — yangi qator yo'q. */
  yangi: F2Baho | null;
  /** Yagona hujjat jami: yangi − eski (eski minus ishorali, shuning uchun yig'indi). */
  sof: F2Baho;
};

/**
 * `nkOl(manbaAktId)` — manba aktning O'Z podvali foizlari (storno bloki yoki manba akt); null — smeta podvali.
 * `yangiKesim` — yangi qatorlar kesimi (null/bo'sh — yo'q).
 */
export function pereraschetBaholash(
  bloklar: readonly PereraschetBlok[], nkOl: (manbaAktId: number) => AktPodvalNk | null, yangiKesim: Kesim | null, smeta: HisobKirish,
  imzoOl: (manbaAktId: number) => AktImzoJami | null = () => null,
): PereraschetBaho {
  const blokBirlik = (b: PereraschetBlok): F2Blok => ({ kalit: `s:${b.manbaAktId}`, nom: b.raqam ?? String(b.manbaAktId), kesim: b.kesim, nk: nkOl(b.manbaAktId), imzo: imzoOl(b.manbaAktId) });
  const yangiBor = !!yangiKesim && (Object.keys(yangiKesim.summalar).length > 0 || yangiKesim.nomalum !== 0 || yangiKesim.nomalumSoni > 0 || yangiKesim.summasizSoni > 0 || !!yangiKesim.yaxlit || yangiKesim.yaxlitQator != null);
  const yangiBlok: F2Blok | null = yangiBor ? { kalit: 'yangi', nom: 'yangi', kesim: yangiKesim! } : null;
  const eskiBloklar = bloklar.map(blokBirlik);
  return {
    bloklar: bloklar.map((b, i) => ({ blok: b, hujjatPodvali: !!eskiBloklar[i].nk, baho: f2Baholash([eskiBloklar[i]], smeta) })),
    eski: eskiBloklar.length ? f2Baholash(eskiBloklar, smeta) : null,
    yangi: yangiBlok ? f2Baholash([yangiBlok], smeta) : null,
    sof: f2Baholash([...eskiBloklar, ...(yangiBlok ? [yangiBlok] : [])], smeta),
  };
}

/** Excel hujjat (`f2Hujjat.eskiBloklar`) uchun eski bloklar: har biri o'z podvali (nk) bilan; podval yo'q - nk null (smeta podvali). */
export function eskiBloklarHujjat(
  bloklar: readonly PereraschetBlok[], nkOl: (manbaAktId: number) => AktPodvalNk | null,
  imzoOl: (manbaAktId: number) => AktImzoJami | null = () => null, yaxlitOl?: (manbaAktId: number) => ReadonlySet<number>,
): Array<{ nom: string; nk: Partial<Record<string, number>> | null; imzo: AktImzoJami | null; yaxlitIds?: ReadonlySet<number>; qatorlar: Array<{ id: number; kod: string | null; nom: string; birlik: string | null; kat: string | null; tur: string; hajm: number | null; narx: number | null; summa: number | null; trUsul?: string }> }> {
  return bloklar.map((b) => {
    const nk = nkOl(b.manbaAktId);
    const toza = nk ? Object.fromEntries(Object.entries(nk).filter(([, v]) => v != null && Number.isFinite(Number(v))).map(([k, v]) => [k, Number(v)])) : null;
    return { nom: b.raqam || String(b.manbaAktId), nk: toza, imzo: imzoOl(b.manbaAktId), ...(yaxlitOl ? { yaxlitIds: yaxlitOl(b.manbaAktId) } : {}), qatorlar: b.qatorlar.map((q) => ({ id: q.qatorId, kod: q.kod, nom: q.nom, birlik: q.birlik, kat: q.kat, tur: q.tur, hajm: q.hajm, narx: q.narx, summa: q.summa, ...(q.trUsul ? { trUsul: q.trUsul } : {}) })) };
  });
}
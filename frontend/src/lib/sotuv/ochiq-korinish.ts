/**
 * Uy sotish OCHIQ sahifasi (xaridor ko'radi) — sof funksiyalar: snapshot turlari, samarali holat, shaxmatka/filtr adapteri, havolalar.
 * Snapshot manbasi: /api/uy-ochiq (R2 keshi; migratsiya 20270212004300). Pul hisobi YO'Q: narx_m2 va narx_jami bazadan tayyor keladi;
 * bu yerda faqat ko'rsatish (qisqartirish, tartib). Narxsiz birlik: n/j yo'q -> «narxni so‘rang» (NULL != 0).
 * Admin shaxmatka mantig'i (shaxmatkaTuz, filtrMos) qayta ishlatiladi — alohida shaxmatka algoritmi yozilmagan.
 */
import type { Birlik, BirlikHolat, BirlikTur } from '../../api/t2-sotuv';
import { filtrMos, shaxmatkaTuz, type ShaxmatkaFiltr } from './shaxmatka-korinish';

export type OchiqHolat = 'b' | 'r' | 's';
export type OchiqBirlik = {
  i: number; b: number; p?: number; q?: number; r: string; t?: string; x?: number; m: number; my?: number; mo?: number; mb?: number;
  v?: 'UZS' | 'USD'; n?: number; j?: number; h: OchiqHolat; e?: number; pl?: number; pd?: string; yo?: string;
};
export type OchiqPlanirovka = { id: number; nom: string; xona?: number | null; maydon?: number | null; yashash?: number | null; oshxona?: number | null };
export type OchiqSnapshot = {
  ok: true; muhr: number; yaratildi: string;
  loyiha: { slug: string; nom: string; hudud?: string; sotuvchi?: string; tel?: string; telegram?: string; tavsif?: string;
    topshirish_sana?: string; reyestr_raqam?: string; reyestr_sana?: string; bron_soat?: number };
  binolar: Array<{ id: number; nom: string; manzil?: string }>;
  planirovkalar: OchiqPlanirovka[];
  birliklar: OchiqBirlik[];
  hisob: { jami: number; bosh?: number; bron?: number; sotilgan?: number; min_m2?: number; max_m2?: number; min_jami?: number };
};

/** Bron muddati o'tgan bo'lsa (snapshot eskirgan bo'lishi mumkin) birlik bo'sh deb ko'rsatiladi. `hozirS` — epoch soniya. */
export function samarali(b: OchiqBirlik, hozirS: number): 'bosh' | 'bron' | 'sotilgan' {
  if (b.h === 's') return 'sotilgan';
  if (b.h === 'r') return b.e != null && b.e > hozirS ? 'bron' : 'bosh';
  return 'bosh';
}

const TURLAR: readonly BirlikTur[] = ['xonadon', 'uy', 'tijorat', 'parking', 'ombor'];

/** Ochiq birlik -> admin Birlik shakli (shaxmatkaTuz / filtrMos ishlatish uchun). */
export function birlikShaklida(b: OchiqBirlik, hozirS: number): Birlik {
  const holat: BirlikHolat = samarali(b, hozirS);
  return {
    id: b.i, podyezd: b.p ?? 1, qavat: b.q ?? 0, raqam: b.r, tur: (TURLAR as readonly string[]).includes(b.t ?? '') ? (b.t as BirlikTur) : 'xonadon',
    xona_soni: b.x ?? null, maydon: b.m, maydon_yashash: b.my ?? null, maydon_oshxona: b.mo ?? null, maydon_balkon: b.mb ?? null,
    shift: null, pardoz: b.pd ?? null, yon: b.yo ?? null, manzara: null, planirovka_id: b.pl ?? null,
    narx_m2: b.n ?? null, narx_jami: b.j ?? null, valyuta: b.v ?? 'UZS', holat, versiya: 0,
    bron_id: null, bron_tugaydi: holat === 'bron' && b.e ? new Date(b.e * 1000).toISOString() : null, bitim_id: null, mijoz: null,
  };
}

export type OchiqFiltr = ShaxmatkaFiltr & { faqatBosh: boolean; planirovkaId: number | null };
export const OCHIQ_BOSH_FILTR: OchiqFiltr = { xonalar: [], maydonDan: null, maydonGacha: null, narxDan: null, narxGacha: null, holatlar: [], faqatBosh: false, planirovkaId: null };

export const ochiqFiltrBormi = (f: OchiqFiltr): boolean =>
  f.faqatBosh || f.planirovkaId != null || f.xonalar.length > 0 || [f.maydonDan, f.maydonGacha, f.narxDan, f.narxGacha].some((x) => x != null);

/** Filtrga mos birliklar (admin filtrMos + bo'sh-faqat + planirovka). Nomos katak shaxmatkada xira ko'rsatiladi. */
export function ochiqMos(b: Birlik, f: OchiqFiltr): boolean {
  if (f.faqatBosh && b.holat !== 'bosh') return false;
  if (f.planirovkaId != null && b.planirovka_id !== f.planirovkaId) return false;
  return filtrMos(b, f);
}

/** Bino bo'yicha shaxmatka (podyezd x qavat). */
export function binoShaxmatka(snap: OchiqSnapshot, binoId: number, hozirS: number) {
  return shaxmatkaTuz(snap.birliklar.filter((x) => x.b === binoId).map((x) => birlikShaklida(x, hozirS)));
}

/** Xona tugmalari: mavjud xonalar soni (4 — «4+»). */
export function xonaVariantlari(birliklar: readonly OchiqBirlik[]): number[] {
  const s = new Set<number>();
  for (const b of birliklar) if (b.x != null && b.x > 0 && (b.t ?? 'xonadon') !== 'parking') s.add(Math.min(4, b.x));
  return [...s].sort((a, c) => a - c);
}

/** Bo'sh birliklar ro'yxati (karta ko'rinishi uchun): narx bo'yicha o'sish, narxsizlar oxirida. */
export function boshRoyxat(birliklar: readonly Birlik[], f: OchiqFiltr): Birlik[] {
  return birliklar.filter((b) => b.holat === 'bosh' && ochiqMos(b, f))
    .sort((a, c) => (a.narx_jami ?? Infinity) - (c.narx_jami ?? Infinity) || a.raqam.localeCompare(c.raqam, undefined, { numeric: true }));
}

export const telRaqam = (tel: string | undefined | null): string | null => {
  const d = String(tel ?? '').replace(/\D/g, '');
  return d.length >= 9 && d.length <= 15 ? (d.length === 9 ? '998' + d : d) : null;
};
export const telHavola = (tel: string | undefined | null): string | null => { const r = telRaqam(tel); return r ? 'tel:+' + r : null; };
/** t.me havolasi; matn oldindan to'ldiriladi (xaridor Telegramda yozadi — bu so'rov yozuvi EMAS, yozuv faqat forma orqali). */
export const telegramHavola = (nom: string | undefined | null, matn?: string): string | null => {
  const u = String(nom ?? '').replace(/^@/, '').trim();
  if (!/^[A-Za-z0-9_]{4,32}$/.test(u)) return null;
  return 'https://t.me/' + u + (matn ? '?text=' + encodeURIComponent(matn.slice(0, 300)) : '');
};

/** Sana ko'rsatish: «2027-12-31» -> «2027 · IV chorak» (aniq kunni sotuvchi shartnomada beradi). */
export function chorak(sana: string | undefined | null): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(String(sana ?? ''));
  if (!m) return null;
  return `${m[1]} · ${['I', 'II', 'III', 'IV'][Math.floor((Number(m[2]) - 1) / 3)]}`;
}

export const OCHIQ_MANZIL = (slug: string) => '/uy/' + slug;

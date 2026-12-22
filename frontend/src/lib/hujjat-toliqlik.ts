/**
 * Hujjat to'liqligi — sof qoidalar (pul hisobi YO'Q): rekvizitsiz F2 aktlari, AOSR da yetishmayotganlar,
 * F-2 ga bog'lanmagan sotuv F-3 va takror F-3 raqamlari. Taklif — faqat taklif: yozuv foydalanuvchi tasdig'i bilan.
 */
import { f2Birliklar, type F2Birlik } from './sverka-1c/f2-moslash';
import type { MoslashF3, MoslashShartnoma } from './sverka-1c/turlar';

/** Akt oyining oxirgi kuni (bugundan keyin bo'lmaydi). Oy noma'lum — null (sana o'ylab topilmaydi). */
export function oyOxiriTaklif(oy: string | null | undefined, bugun: string): string | null {
  const m = /^(\d{4})-(\d{2})/.exec(oy ?? '');
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const kun = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().slice(0, 10);
  return kun > bugun ? bugun : kun;
}

export type AosrKamchilik = 'boglanish' | 'sana' | 'imzo' | 'fayl';
export type AosrToliqlikAkt = {
  boglangan_ish_soni?: number | null; sana: string | null; pdf_url: string | null;
  komissiya?: Array<{ fio?: string | null }> | null;
};
export function aosrKamchiliklari(a: AosrToliqlikAkt): AosrKamchilik[] {
  const out: AosrKamchilik[] = [];
  if (!a.boglangan_ish_soni) out.push('boglanish');
  if (!a.sana) out.push('sana');
  const k = Array.isArray(a.komissiya) ? a.komissiya : [];
  if (!k.length || k.some((x) => !String(x.fio ?? '').trim())) out.push('imzo');
  if (!a.pdf_url) out.push('fayl');
  return out;
}

export type F3Boglanmagan = {
  shartnomaId: number; shartnomaRaqam: string; f3: MoslashF3;
  /** Hech bir F-3 ga kirmagan, shu oygacha bo'lgan tasdiqlangan F-2 (yoki reestr qatori). */
  nomzodlar: F2Birlik[];
  /** Oldindan belgilanadiganlari: F-3 bilan BIR OYDAGI nomzodlar. */
  taklif: string[];
};

export function f3Boglanmaganlar(shartnomalar: readonly MoslashShartnoma[]): F3Boglanmagan[] {
  const out: F3Boglanmagan[] = [];
  for (const m of shartnomalar) {
    const birliklar = f2Birliklar(m);
    for (const f3 of m.f3) {
      if ((f3.akt_ids?.length ?? 0) > 0 || birliklar.some((b) => b.forma3Id === f3.id)) continue;
      const oy = f3.sotuv_sana.slice(0, 7);
      const nomzodlar = birliklar.filter((b) => b.forma3Id == null && b.oy != null && b.oy <= oy && (b.aktId == null || b.holat === 'tasdiqlangan'));
      out.push({ shartnomaId: m.id, shartnomaRaqam: m.raqam, f3, nomzodlar, taklif: nomzodlar.filter((b) => b.oy === oy).map((b) => b.kalit) });
    }
  }
  return out;
}

export type F3Takror = { shartnomaRaqam: string; raqam: string; soni: number };
/** Bitta shartnoma ichida bir xil raqamli sotuv F-3 lar. Raqamsizlar takror hisoblanmaydi. */
export function f3TakrorRaqamlar(shartnomalar: readonly MoslashShartnoma[]): F3Takror[] {
  const out: F3Takror[] = [];
  for (const m of shartnomalar) {
    const soni = new Map<string, number>();
    for (const f of m.f3) { const r = String(f.raqam ?? '').trim(); if (r) soni.set(r, (soni.get(r) ?? 0) + 1); }
    for (const [raqam, n] of soni) if (n > 1) out.push({ shartnomaRaqam: m.raqam, raqam, soni: n });
  }
  return out;
}

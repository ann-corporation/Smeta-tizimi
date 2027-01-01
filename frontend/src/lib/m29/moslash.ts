/**
 * Ombor nomini smeta materialiga bog'lash (M-29). TOZA modul.
 *
 * Tartib (taxmin YO'Q):
 *   1) aynan kalit: normNom(nom) + normBir(birlik) — avvalgi qoida;
 *   2) TASDIQLANGAN sinonim: `t2_material_alias` (ostatka guruhlashi) va `t2_ombor_lugat` (omborchi lug'ati) — ikkala tomonning
 *      kanonik nomi bir xil bo'lsa;
 *   3) birlik boshqa bo'lsa — faqat aniq nisbat (kg ↔ t, m ↔ km; `lib/ombor-import/birlik`), miqdor shu nisbatga ko'paytiriladi.
 * Bir nechta smeta materiali mos kelsa — bog'lanmaydi («noaniq»): qaysi biriligini odam hal qiladi.
 */
import { birlikKoef, birlikNormal } from '../ombor-import/birlik';
import { normBir, normNom } from '../f2-match-engine';

export const matKalit = (nom: unknown, bir: unknown) => `${normNom(nom)}||${normBir(bir)}`;

/** Tasdiqlangan sinonim: `birlik` bo'lsa — faqat shu birlikdagi yozuvga tegishli. */
export interface M29Sinonim { alias: string; kanonik: string; birlik?: string | null }

/** `koef`: 1 ombor birligi = koef smeta birligi. */
export type M29Mos = { kalit: string; koef: number };
export type M29MosNatija = { mos: M29Mos } | { mos: null; noaniq: string[] };

export type M29Moslagich = (nom: string | null, birlik: string | null) => M29MosNatija;

/** Kanonik nom kalitlari (o'zi + tasdiqlangan sinonimlar). */
function sinonimXarita(sinonimlar: readonly M29Sinonim[]) {
  const m = new Map<string, Array<{ bir: string | null; kanonik: string }>>();
  for (const s of sinonimlar) {
    const a = normNom(s.alias), k = normNom(s.kanonik);
    if (!a || !k || a === k) continue;
    const r = m.get(a) ?? [];
    r.push({ bir: s.birlik?.trim() ? normBir(s.birlik) : null, kanonik: k });
    m.set(a, r);
  }
  return (nom: string | null, birlik: string | null): Set<string> => {
    const a = normNom(nom);
    const out = new Set<string>(a ? [a] : []);
    const b = normBir(birlik);
    for (const x of m.get(a) ?? []) if (x.bir == null || x.bir === b) out.add(x.kanonik);
    return out;
  };
}

/** Birlik nisbati: 1 `dan` = ? `ga`. Aniq nisbat bo'lmasa — null. */
function birlikNisbat(dan: string | null, ga: string | null): number | null {
  if (normBir(dan) === normBir(ga)) return 1;
  const a = birlikNormal(dan), b = birlikNormal(ga);
  return a && b ? birlikKoef(a, b) : null;
}

export function m29Moslagich(materiallar: Iterable<{ kalit: string; nom: string; birlik: string | null }>, sinonimlar: readonly M29Sinonim[] = []): M29Moslagich {
  const kanonlar = sinonimXarita(sinonimlar);
  const aynan = new Set<string>();
  const nomBoyicha = new Map<string, Array<{ kalit: string; nom: string; birlik: string | null }>>();
  for (const m of materiallar) {
    aynan.add(m.kalit);
    for (const k of kanonlar(m.nom, m.birlik)) { const r = nomBoyicha.get(k) ?? []; r.push(m); nomBoyicha.set(k, r); }
  }
  const kesh = new Map<string, M29MosNatija>();
  const top = (nom: string | null, birlik: string | null): M29MosNatija => {
    const kalit = matKalit(nom, birlik);
    if (aynan.has(kalit)) return { mos: { kalit, koef: 1 } };
    const nomzod = new Map<string, { koef: number; nom: string }>();
    for (const k of kanonlar(nom, birlik)) for (const m of nomBoyicha.get(k) ?? []) {
      const koef = birlikNisbat(birlik, m.birlik);
      if (koef != null) nomzod.set(m.kalit, { koef, nom: `${m.nom} (${m.birlik ?? '—'})` });
    }
    // Birligi aynan mos nomzod bitta bo'lsa — aylantirishli nomzodlardan ustun.
    const teng = [...nomzod].filter(([, x]) => x.koef === 1);
    const tanlov = teng.length === 1 ? teng : [...nomzod];
    if (tanlov.length === 1) return { mos: { kalit: tanlov[0][0], koef: tanlov[0][1].koef } };
    return { mos: null, noaniq: tanlov.map(([, x]) => x.nom) };
  };
  return (nom, birlik) => {
    const k = `${nom ?? ''}\u0000${birlik ?? ''}`;
    let r = kesh.get(k);
    if (!r) { r = top(nom, birlik); kesh.set(k, r); }
    return r;
  };
}

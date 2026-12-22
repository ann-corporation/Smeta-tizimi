/**
 * Kiruvchi ESF JSON (yetkazuvchidan) → xarid hujjatini to'ldirish taklifi (toza funksiya).
 * Faqat ESF da BOR qiymatlar taklif qilinadi (raqam, sana); summalar faqat SOLISHTIRILADI — QURAI dagi xarid summasi o'zgartirilmaydi.
 */
import { soliqEsfOqi, somTiyin, type EsfHujjat } from './esf-hujjat';
import { esfValidatsiya, type EsfXato } from './esf-validator';
import { stirToza } from './esf-tayyorlash';

export type Mos = boolean | null;
export interface KiruvchiEsfTaklif {
  hujjat: EsfHujjat;
  raqam: string | null; sana: string | null;
  sotuvchiNom: string | null; sotuvchiStir: string | null;
  /** null — solishtirib bo'lmaydi (bir tomonda qiymat yo'q). */
  stirMos: Mos; asosMos: Mos; qqsMos: Mos;
}
export type KiruvchiEsfNatija = { ok: true; taklif: KiruvchiEsfTaklif } | { ok: false; xabar: string; xatolar: EsfXato[] };

export function kiruvchiEsfTaklif(matn: string, xarid: { inn: string | null; asos: number | null; nds: number | null }): KiruvchiEsfNatija {
  const o = soliqEsfOqi(matn);
  if (!o.ok) return { ok: false, xabar: o.xabar, xatolar: [] };
  const v = esfValidatsiya(o.hujjat, 'kiruvchi');
  if (!v.ok) return { ok: false, xabar: 'ESF tekshiruvdan o‘tmadi — hech narsa to‘ldirilmadi.', xatolar: v.xatolar };
  const h = o.hujjat;
  const tiyinMos = (a: number | null, b: number | null): Mos => { const x = somTiyin(a); return x == null || b == null ? null : x === b; };
  const inn = xarid.inn ? stirToza(xarid.inn) : null;
  return {
    ok: true,
    taklif: {
      hujjat: h, raqam: h.hujjat.raqam, sana: h.hujjat.sana, sotuvchiNom: h.sotuvchi.nom, sotuvchiStir: h.sotuvchi.stir,
      stirMos: inn && h.sotuvchi.stir ? inn === h.sotuvchi.stir : null,
      asosMos: tiyinMos(xarid.asos, h.jami.summaNdsizTiyin),
      qqsMos: tiyinMos(xarid.nds, h.jami.qqsTiyin),
    },
  };
}

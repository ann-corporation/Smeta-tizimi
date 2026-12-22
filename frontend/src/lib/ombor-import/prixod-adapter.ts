/**
 * «Приход» importi (PrixodQator) → sifat tahlili ulagichi. Sof funksiya.
 * Import ustunlarida narx, obyekt, STIR, provodka YO'Q — shuning uchun ular tekshirilmaydi va «ustun yo'q» deb belgilanadi (o'ylab topilmaydi).
 * Takror va xato qatorlar mavjud oqimda (server kaliti / parser) hal qilinadi; bu yerda faqat «yangi» qatorlar tahlil qilinadi.
 */
import type { PrixodQator } from '../ombor-prixod/turlar';
import { importReja, sifatHisobot } from './tahlil';
import type { ImportReja, ImportQator, NavbatSabab, RadSabab, SifatHisobot } from './turlar';

export type PrixodUstunlar = { narx: false; obyekt: false; stir: false; provodka: false };
export const PRIXOD_USTUNLAR: PrixodUstunlar = { narx: false, obyekt: false, stir: false, provodka: false };

export type PrixodTahlil = {
  reja: ImportReja; sifat: SifatHisobot;
  /** manbaQator → sabablar: bu qatorlar yozilmaydi (kutish). */
  kutish: ReadonlyMap<number, NavbatSabab[]>;
  rad: ReadonlyMap<number, RadSabab>;
  /** manbaQator → faqat axborot (yozishga to'sqinlik qilmaydi). */
  ogoh: ReadonlyMap<number, NavbatSabab[]>;
  ustunlar: PrixodUstunlar;
};

const BLOK_BOSHQA = (s: NavbatSabab) => s !== 'NARX_YOQ' && s !== 'OBYEKT_YOQ';

export function prixodTahlil(qatorlar: readonly PrixodQator[]): PrixodTahlil {
  const yangi = qatorlar.filter((q) => q.holat === 'yangi');
  const xom: ImportQator[] = yangi.map((q) => ({
    hujjat_raqam: null, qator_no: q.manbaQator, sana: q.sana, nomi: q.nom || null, birligi: q.birlik || null, miqdor: q.miqdor,
    narx: null, obyekt: null, kontragent: q.yetkazuvchi || null, stir: null, provodka: null,
  }));
  const reja = importReja(xom, { mavjud_kalitlar: new Set(), kontragentlar: [], sinonimlar: [], kontragent_tekshir: false });
  const kutish = new Map<number, NavbatSabab[]>(), rad = new Map<number, RadSabab>(), ogoh = new Map<number, NavbatSabab[]>();
  reja.qatorlar.forEach((n, i) => {
    const m = yangi[i].manbaQator;
    if (n.holat === 'rad' && n.rad_sabab) rad.set(m, n.rad_sabab);
    else if (n.holat === 'kutish') kutish.set(m, n.sabablar.filter(BLOK_BOSHQA));
    else if (n.sabablar.some(BLOK_BOSHQA)) ogoh.set(m, n.sabablar.filter(BLOK_BOSHQA));
  });
  return { reja, sifat: sifatHisobot(reja), kutish, rad, ogoh, ustunlar: PRIXOD_USTUNLAR };
}

/**
 * Ctrl+K uchun sozlama bo'limlari: reestr (`qobiq-reestr.json` sozlama) dan, KO'RINISH qoidasi (`./ruxsat`) bilan — foydalanuvchi
 * ko'rmaydigan bo'lim (Kompaniya/Pult) qidiruvda ham chiqmaydi. Sof funksiya (React yo'q).
 */
import { QOBIQ_REESTR } from '../reestr';
import { bolimKorinadi, qatlamKorinadi, type SozlamaKontekst } from './ruxsat';

export type SozlamaBandi = { kalit: string; nom: string; izoh: string; yol: string };

export function sozlamaBandlari(k: SozlamaKontekst, tr: (s: string) => string = (s) => s): SozlamaBandi[] {
  const { qatlamlar, bolimlar } = QOBIQ_REESTR.sozlama;
  return qatlamlar
    .filter((q) => q.platforma.includes('veb') && qatlamKorinadi(q, bolimlar, k))
    .flatMap((q) => bolimlar
      .filter((b) => b.qatlam === q.kod && bolimKorinadi(b, k))
      .map((b) => ({
        kalit: `${q.kod}.${b.kod}`,
        nom: tr(b.nom),
        izoh: [tr('Sozlama'), tr(q.nom), b.izoh ? tr(b.izoh) : ''].filter(Boolean).join(' · '),
        yol: `${q.yol}/${b.kod}`,
      })));
}

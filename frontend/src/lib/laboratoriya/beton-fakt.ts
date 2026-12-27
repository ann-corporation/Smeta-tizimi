/** Beton quyilgan faktni aniqlash (SQL t2_lab_beton_fakt_v1 bilan bir xil qoida): nomida «бетон», birligi m³, yig'ma/buzish emas. */
import { birlikTahlil } from '../usta/birlik';

export const BETON_NOM = /бетон|beton/i;
export const BETON_EMAS = /разборк|демонтаж|сборн|разруш|сверлен|пробивк|buzish|yig'ma/i;

export function betonQuyishmi(nom: string | null | undefined, birlik: string | null | undefined): boolean {
  const s = String(nom ?? '');
  return BETON_NOM.test(s) && !BETON_EMAS.test(s) && birlikTahlil(birlik)?.asos === 'm³';
}

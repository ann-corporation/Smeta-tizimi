import { birlikKaliti, nomKaliti } from '../ombor-moslash/moslash';
import type { PrixodOgoh, PrixodQator } from './turlar';

type Kirim = Pick<PrixodQator, 'nom' | 'birlik' | 'miqdor'>;
const sifatBirligi = (x: string): string => {
  const kalit = birlikKaliti(x);
  return kalit === 'tona' ? 'tn' : kalit;
};

/** Tekshirishga signal. Miqdor, birlik va manba qiymati o‘zgarishsiz qoladi. */
export function kirimSifatOgohlari(q: Kirim): PrixodOgoh[] {
  const nom = nomKaliti(q.nom);
  const birlik = sifatBirligi(q.birlik);
  const ogohlar: PrixodOgoh[] = [];
  if (/\bgazo\s?blok\b/.test(nom)) {
    if (birlik === 'm2' || birlik === 'tn' || birlik === 'kg') ogohlar.push('GAZOBLOK_BIRLIK');
    // Importdagi bitta kirim qatori uchun qo‘lda tekshirish chegarasi. U buxgalteriya limiti emas.
    if (birlik === 'm3' && q.miqdor != null && q.miqdor >= 1_000) ogohlar.push('GAZOBLOK_HAJM');
  }
  if (/\bgranit/.test(nom) && birlik === 'sht') ogohlar.push('GRANIT_BIRLIK');
  return ogohlar;
}

/** Hujjat raqami, yetkazuvchi va material nomi bir xil bo‘lsa, turli birliklar alohida tekshiriladi. */
export function hujjatBirliklariniTekshir(qatorlar: readonly PrixodQator[]): void {
  const hujjatlar = new Map<string, { birliklar: Set<string>; qatorlar: PrixodQator[] }>();
  for (const q of qatorlar) {
    if (!q.hujjat || !q.yetkazuvchi || !q.nom || !q.birlik) continue;
    const hujjat = q.hujjat.normalize('NFKC').trim().toLowerCase();
    const kalit = JSON.stringify([hujjat, nomKaliti(q.yetkazuvchi), nomKaliti(q.nom)]);
    const guruh = hujjatlar.get(kalit) ?? { birliklar: new Set<string>(), qatorlar: [] };
    guruh.birliklar.add(sifatBirligi(q.birlik));
    guruh.qatorlar.push(q);
    hujjatlar.set(kalit, guruh);
  }
  for (const g of hujjatlar.values()) {
    if (g.birliklar.size > 1) for (const q of g.qatorlar) q.ogohlar.push('HUJJAT_BIRLIK_FARQI');
  }
}

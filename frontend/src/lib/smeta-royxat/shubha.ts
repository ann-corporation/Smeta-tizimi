/**
 * Ishonch yuqori, lekin norma boshqa ishniki bo'lishi mumkin: shunday qatorlar «Tayyor» bo'lib o'tib ketmaydi, foydalanuvchidan bir marta so'raladi.
 * Ball so'z o'xshashligini o'lchaydi, bu yerda esa smetachi ko'z yugurtiradigan farqlar tekshiriladi: raqam, amal, «без / с», bir-birini inkor
 * qiladigan sifat, bir jadvalning ro'yxatda aytilmagan qatori va bir xil nomli boshqa norma. Ro'yxat oqimiga xos: Smetachi AI tanloviga tegmaydi.
 */
import { t } from '../../i18n/til';
import { dalilOl } from '../smeta-ai/norm-dalil';
import { normMatni } from '../smeta-ai/norm-moslash';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { jadvalKalit } from '../smeta-ai/worker';
import { nomZiddiyati, raqamlar, v } from './nom-zidligi';

const qolip = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/\d+(?:[.,]\d+)?/g, '#').replace(/[^\p{L}#]+/gu, ' ').trim();
/** Yordamchi so'zlarsiz va raqamlar sonda: «диаметром до: 50 мм» = «диаметром 50 мм», «на две стороны» = «на 2 стороны». */
const aynan = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/(?<!\p{L})две(?!\p{L})/gu, '2').replace(/(?<!\p{L})(?:до|из|и|с|со|на|в|под|полы|по|для)(?!\p{L})/gu, ' ').replace(/[^\p{L}\d]+/gu, ' ').trim();

export type ShubhaNomzod = { id: string; kod: string; nom: string };
/** Tanlangan normani foydalanuvchi ko'rib chiqishi kerak bo'lgan sabab (birinchi topilgani), yo'q bo'lsa null. */
export function normaShubhasi(ish: string, norma: ShubhaNomzod, nomzodlar: readonly ShubhaNomzod[]): string | null {
  const zid = nomZiddiyati(ish, norma.nom);
  if (zid) return zid;
  const q = normMatni(ish), n = norma.nom, dq = dalilOl(q), dn = dalilOl(n), RQ = raqamlar(q), RN = raqamlar(n);
  // Normaning o'z sharti (grunt guruhi, hajm, balandlik…) ro'yxatda umuman aytilmagan: narx shunga bog'liq, taxmin foydalanuvchida.
  const aytilgan = new Set(dq.param.map(p => p.tur)), aytilmagan = dn.param.find(p => p.tur !== 'qalinlik' && !aytilgan.has(p.tur) && !p.son.some(x => RQ.has(x)));
  if (aytilmagan && !dn.ustqoyma) return t('Normada {n} yozilgan, ro‘yxatda aytilmagan: jadvaldan to‘g‘ri qatorni tanlang', { n: v(aytilmagan.son.join('–')) });
  const jadval = jadvalKalit(kodKalit(norma.kod) ?? norma.kod), Q = qolip(n), A = aynan(n);
  for (const c of nomzodlar) {
    if (c.id === norma.id) continue;
    if (aynan(c.nom) === A) return t('Xuddi shu nomli boshqa norma ham bor: {k}', { k: c.kod });
    // Bir jadvalning faqat raqami bilan farq qiladigan qatori: qaysi biri ekani ro'yxatda aytilmagan.
    if (jadvalKalit(kodKalit(c.kod) ?? c.kod) !== jadval || qolip(c.nom) !== Q) continue;
    const C = raqamlar(c.nom), farq = [...RN].filter(x => !C.has(x));
    if (farq.length && !farq.some(x => RQ.has(x)) && !dq.param.some(p => dn.param.some(x => x.tur === p.tur && farq.some(f => x.son.includes(f)))))
      return t('Normada {n} yozilgan, ro‘yxatda aytilmagan: jadvaldan to‘g‘ri qatorni tanlang', { n: v(farq.join(', ')) });
  }
  return null;
}

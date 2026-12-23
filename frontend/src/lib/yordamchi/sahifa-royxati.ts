/**
 * Yordamchi ochadigan sahifalar: menyu bandlari (shu rol/ruxsat/modul filtri) + chap relsdagi «Logistika» bo'limi.
 * Bo'lim relsda hammaga ko'rinadi va muhitni o'zi cheklaydi (LogistikaMarkazi: ta'minot huquqisiz — «Reyslarim» va «Tashuvchi»), shuning
 * uchun haydovchi «logistika» desa o'z muhitiga tushadi. Ta'minot huquqisiz omborda ishlaydigan odam esa avvalgidek «Ta'minot va sklad» ga.
 * Bu ruxsat bermaydi: sahifa va ma'lumotni server tekshiradi.
 */
import { menyuRuxsati } from '../company-authorization/route-permission';
import { menyuModulYoqilgan } from '../modullar';
import { ruxsatlar, type NavKontekst } from '../nav/navFiltr';
import { navSahifa, ruxsatMos } from '../nav/navReestr';
import type { YordamchiSahifa } from './sahifa-qidiruv';

const LOGISTIKA = '/admin/yuk-birjasi';
const SKLAD = '/admin/logistika';
const LOGISTIKA_SOZLARI = ['logistika', 'логистика', 'logistics'];

export function yordamchiRoyxati(bandlar: readonly YordamchiSahifa[], nk: NavKontekst): readonly YordamchiSahifa[] {
  if (!bandlar.length || bandlar.some((b) => b.yol === LOGISTIKA) || !menyuModulYoqilgan(LOGISTIKA, nk.modullar)) return bandlar;
  /* Sklad sahifasi faqat reys huquqi (logistics.trip) tufayli ko'rinsa — bu haydovchi, omborchi emas. */
  const omborda = bandlar.some((b) => b.yol === SKLAD) && ruxsatMos((menyuRuxsati(SKLAD) ?? []).filter((r) => r !== 'logistics.trip'), ruxsatlar(nk));
  if (omborda) return bandlar.map((b) => (b.yol === SKLAD ? { ...b, iboralar: LOGISTIKA_SOZLARI } : b));
  const s = navSahifa(LOGISTIKA);
  return s ? [...bandlar, { yol: s.yol, nom: s.nom, guruh: s.guruh.nom }] : bandlar;
}

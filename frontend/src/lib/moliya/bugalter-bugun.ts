/**
 * Buxgalterning birinchi ekrani («Moliya»): bugun nima kutilmoqda. Toza hisob, faqat mavjud o'qishlardan; yangi pul formulasi yo'q.
 * Xodimlarning shaxsiy va tibbiy ma'lumoti bu yerga kirmaydi (buxgalterga avval ham ochilmagan).
 */
import { t } from '../../i18n/til';
import type { BankNavbat, BuxTolovMuddat } from '../../api/t2-bux-hisob';
import type { Fakturalanmagan } from '../../api/t2-bux-yangi';
import type { AktImzosiz } from '../../api/t2-akt-imzosiz';
import { manbaHolati, tartibla, type IshQatori, type IshRoyxati, type Manba } from '../idora/ish-royxati';

const BUX = '/admin/buxgalteriya?tab=';

export function bugalterBugun(k: {
  bugun: string; muddat: Manba<BuxTolovMuddat>; bank: Manba<BankNavbat>; imzosiz: Manba<AktImzosiz>; f3: Manba<Fakturalanmagan>;
  /** «To'lash kerak» turgan xaridlar soni; ruxsat bo'lmasa 0. */
  xarid: Manba<number>;
  /** Buyurtmachining 60 kundan oshgan qarzi (QQS bilan). `bor=false` — to'lov yozuvlari kiritilmagan, qarz noma'lum. */
  qarz60: Manba<{ bor: boolean; summa: number | null }>;
}): IshRoyxati {
  const q: IshQatori[] = [];
  const m = k.muddat;
  if (m) {
    const hafta = m.royxat?.filter((x) => x.hafta);
    const otgan = hafta?.filter((x) => x.muddat != null && x.muddat < k.bugun).length ?? 0;
    const soni = hafta ? hafta.length : null;
    if (soni ? true : soni == null && m.hafta_summa != null) q.push({ id: 'tolash', ohang: otgan ? 'ogir' : 'ogoh', soni, summa: m.hafta_summa, matn: t('Yetkazuvchilarga 7 kun ichida to‘lash kerak'),
      izoh: otgan ? t('Muddati o‘tgani: {n} ta', { n: otgan }) : null, yol: `${BUX}hisobkitob&muddat=7` });
    if (m.muddatsiz_soni > 0) q.push({ id: 'muddatsiz', ohang: 'ogoh', soni: m.muddatsiz_soni, matn: t('Ochiq qarzga to‘lov muddati yozilmagan'), izoh: t('Muddatsiz qarz «7 kun ichida» hisobiga kirmaydi'), yol: `${BUX}hisobkitob` });
  }
  if (k.xarid) q.push({ id: 'xarid', ohang: 'ogoh', soni: k.xarid, matn: t('Xarid to‘lovni kutmoqda'), yol: '/admin/xarid' });
  if (k.bank && k.bank.jami.kutmoqda > 0) q.push({ id: 'bank', ohang: 'ogoh', soni: k.bank.jami.kutmoqda, matn: t('Bank ko‘chirmasi qatori hali yozilmagan'), izoh: t('Shartnomaga moslab, qabul qiling'), yol: `${BUX}bankaniq` });
  if (k.imzosiz && k.imzosiz.imzo_sanasiz > 0) q.push({ id: 'imzosiz', ohang: 'ogoh', soni: k.imzosiz.imzo_sanasiz, matn: t('Tasdiqlangan F-2, imzo sanasi kiritilmagan'),
    izoh: k.imzosiz.eng_eski_oy ? t('Eng eskisi: {oy}', { oy: k.imzosiz.eng_eski_oy.split('-').reverse().join('.') }) : null, yol: '/admin/f2-reestr' });
  if (k.f3) {
    const x = k.f3.qatorlar.filter((y) => y.fakturalanmagan_soni > 0);
    const soni = x.reduce((s, y) => s + y.fakturalanmagan_soni, 0);
    if (soni) q.push({ id: 'f3siz', ohang: 'ogir', soni, matn: t('Tasdiqlangan F-2 bor, F-3 chiqarilmagan'), izoh: [...new Set(x.map((y) => y.obyekt).filter(Boolean))].slice(0, 3).join(', ') || null, yol: `/admin/nakopitelniy?obyekt=${x[0].obyekt_id}` });
  }
  if (k.qarz60) {
    if (!k.qarz60.bor) q.push({ id: 'qarz_nomalum', ohang: 'ogoh', soni: null, matn: t('Buyurtmachi qarzi noma’lum: to‘lovlar kiritilmagan'), yol: '/admin/moliya?tab=tolov' });
    else if (k.qarz60.summa == null || k.qarz60.summa > 0) q.push({ id: 'qarz60', ohang: 'ogir', summa: k.qarz60.summa, summaIzoh: t('QQS bilan'), matn: t('Buyurtmachi 60 kundan beri to‘lamagan'), yol: '/admin/qarzdorlik' });
  }
  return { qatorlar: tartibla(q), ...manbaHolati([[k.muddat, t('to‘lov muddatlari')], [k.xarid, t('xarid navbati')], [k.bank, t('bank navbati')], [k.imzosiz, t('imzolangan aktlar')], [k.f3, t('F-3 siz aktlar')], [k.qarz60, t('buyurtmachi qarzi')]]) };
}

/** «Narx va tannarx» xulosa gaplari: avval javob, keyin nima yetishmasligi. Raqam bu yerda hisoblanmaydi (davr.ts, narx.ts). */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import type { YopishTahlil } from '../taminot-nazorat/solishtirma';
import type { QoldiqYigma, Yigma } from './davr';
import type { TannarxObyekt } from './turlar';

export const som = (x: number) => `${pulMatni(x, 0)} ${t('so‘m')}`;
export type Gap = { bosh: string; ikkinchi: string | null; izohlar: string[] };
/** Chegaradan kichik farq «o'zgarmadi»: 1 so'mdan kam. */
const bor = (x: number | null): x is number => x != null && Math.abs(x) >= 1;

export function turdiXulosa(y: Yigma, xs: readonly TannarxObyekt[], bitta: boolean): Gap {
  const bekor = xs.reduce((s, o) => s + o.bekor_qilingan.soni, 0), markaz = xs.reduce((s, o) => s + o.markaziydan_soni, 0), ishsiz = xs.filter((o) => !Object.entries(o.xarajat_kesim).some(([k, v]) => (k === 'ЧЕЛ' || k === 'МАШ') && v != null)).length;
  const bosh = y.jami == null ? t('Haqiqiy tannarx noma’lum: narxi yozilgan kirim ham, xarajat ham yo‘q.')
    : y.narxsiz > 0 ? (bitta ? t('Obyekt shu paytgacha kamida {pul} turdi.', { pul: som(y.jami) }) : t('Obyektlar shu paytgacha kamida {pul} turdi.', { pul: som(y.jami) }))
      : (bitta ? t('Obyekt shu paytgacha {pul} turdi.', { pul: som(y.jami) }) : t('Obyektlar shu paytgacha {pul} turdi.', { pul: som(y.jami) }));
  const ikkinchi = !bor(y.farq) ? null : y.farq > 0 ? t('Olingan material smeta narxidan {pul} qimmatga tushdi.', { pul: som(y.farq) }) : t('Olingan material smeta narxidan {pul} arzonga tushdi.', { pul: som(-y.farq) });
  return { bosh, ikkinchi, izohlar: [
    ...(y.narxsiz > 0 ? [t('{n} ta kirimning narxi noma’lum, ular summaga kirmagan', { n: y.narxsiz })] : []),
    ...(ishsiz > 0 ? [bitta ? t('Ish haqi va mashina xarajati yozilmagan, faqat material ko‘rinyapti') : t('{n} ta obyektda ish haqi va mashina xarajati yozilmagan, ularda faqat material ko‘rinyapti', { n: ishsiz })] : []),
    ...(y.smetasiz > 0 ? [t('{n} ta kirim smetada shu nom bilan topilmadi, smeta bilan solishtirilmadi', { n: y.smetasiz })] : []),
    ...(bekor > 0 ? [t('{n} ta kirim keyin bekor qilingan, lekin summa ichida turibdi', { n: bekor })] : []),
    ...(markaz > 0 ? [t('Markaziy ombordan {n} marta material berilgan, u bu summaga kirmagan', { n: markaz })] : []),
  ] };
}

export function qoldiqXulosa(q: QoldiqYigma): Gap {
  const bosh = q.hisoblangan === 0 ? t('Qolgan ish hali hisoblanmagan. Obyektni oching, bir marta hisoblanadi.')
    : q.farq == null || q.malumBaza == null || q.malumJoriy == null || (q.malumBaza === 0 && q.malumJoriy === 0) ? t('Qolgan ishning bugungi narxi noma’lum: resurslarga yangi narx yozilmagan.')
      : q.farq >= 1 ? t('Qolgan ish bugungi narxda {pul} qimmatroq turadi.', { pul: som(q.farq) }) : q.farq <= -1 ? t('Qolgan ish bugungi narxda {pul} arzonroq turadi.', { pul: som(-q.farq) }) : t('Qolgan ish bugungi narxda ham smetadagidek turadi.');
  return { bosh, ikkinchi: q.malumBaza && q.malumJoriy != null ? t('Smetada {a}, bugungi narxda {b}.', { a: som(q.malumBaza), b: som(q.malumJoriy) }) : null, izohlar: [
    ...(bor(q.nomalumBaza) ? [t('Smeta narxida {pul} turadigan ishning bugungi narxi noma’lum, u bu farqqa kirmagan', { pul: som(q.nomalumBaza) })] : []),
    ...(q.hisoblanmagan > 0 && q.hisoblangan > 0 ? [t('{n} ta obyektda qolgan ish hali hisoblanmagan, obyekt ochilganda hisoblanadi', { n: q.hisoblanmagan })] : []),
    ...(q.eskirgan > 0 ? [t('{n} ta obyektda hisobdan keyin smeta, narx yoki F-2 o‘zgargan, obyekt ochilganda yangilanadi', { n: q.eskirgan })] : []),
  ] };
}

export function yopilganXulosa(d: YopishTahlil): Gap {
  const bosh = d.tekshirildi === 0 ? t('Yopilgan qatorlarni tekshirib bo‘lmadi: o‘sha paytdagi haqiqiy narx yozilmagan.')
    : bor(d.zarar) ? t('Arzon yopilgan qatorlarda {pul} yo‘qotildi.', { pul: som(d.zarar) }) : t('Arzon yopilgan qator topilmadi.');
  return { bosh, ikkinchi: bor(d.foyda) ? t('Haqiqiy narxidan qimmat yopilgan qatorlarda {pul} yutildi.', { pul: som(d.foyda) }) : null,
    izohlar: d.nomalum > 0 ? [t('{n} ta qatorda o‘sha paytdagi narx noma’lum, xulosa yo‘q', { n: d.nomalum })] : [] };
}

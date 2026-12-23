/**
 * «Smeta va haqiqat: material» — server javobi + arzon yopilgan F-2 qatorlaridan xulosa (docs/NAZORAT_2.md §2). Toza funksiya.
 * Arzon yopilgan qatorlar hisobi — Ta'minot nazoratidagi `yopishTahlili`; bu yerda ikkinchi marta hisoblanmaydi.
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import type { PulMatn } from '../pul-va-zarar/qotgan';
import type { YopishTahlil } from '../taminot-nazorat/solishtirma';
import type { FarqRoyxat, FarqTur, MaterialXom, Son } from './turlar';

export type FarqBolim = { id: FarqTur; nom: string; savol: string; asosNomi: string; haqiqiyNomi: string; r: FarqRoyxat };
export type MaterialNatija = {
  bosh: string; ikkinchi: string | null; izohlar: string[]; bolimlar: FarqBolim[];
  birinchi: { matn: string; amal: string; yol: string } | null;
};
/** Arzon yopilgan qatorlar holati: hali o'qilmoqda / o'qib bo'lmadi / haqiqiy narx umuman yo'q / natija. */
export type ArzonHolat = { tur: 'kutilmoqda' } | { tur: 'xato' } | { tur: 'narx_yoq' } | { tur: 'tayyor'; d: YopishTahlil };

const somToliq: PulMatn = (x) => `${pulMatni(x, 0)} ${t('so‘m')}`;
const m29 = (r: FarqRoyxat) => (r.top[0] ? `/admin/m29?obyekt=${r.top[0].obyekt_id}` : '/admin/m29');

export function materialHisobla(x: MaterialXom, arzon: ArzonHolat, som: PulMatn = somToliq): MaterialNatija {
  const r = x.royxat;
  const bolimlar: FarqBolim[] = [
    { id: 'ortiq_sarf', nom: t('Normadan ko‘p sarflangan'), savol: t('Bajarilgan ishga norma bo‘yicha ketishi kerak bo‘lgandan ko‘p hisobdan chiqarilgan'), asosNomi: t('norma'), haqiqiyNomi: t('chiqarilgan'), r: r.ortiq_sarf },
    { id: 'ortiq_olingan', nom: t('Smetadan ko‘p olingan'), savol: t('Obyektga butun smetadagidan ko‘p material kelgan'), asosNomi: t('smetada'), haqiqiyNomi: t('olingan'), r: r.ortiq_olingan },
    { id: 'kam_sarf', nom: t('Ish bajarilgan, material to‘liq chiqarilmagan'), savol: t('M-29 qilinmagan yoki material kam ishlatilgan'), asosNomi: t('norma'), haqiqiyNomi: t('chiqarilgan'), r: r.kam_sarf },
    { id: 'faktsiz', nom: t('Material chiqarilgan, bajarilgan ish yozilmagan'), savol: t('Fakt kiritilmaguncha ortiqcha yoki joyida ekanini aytib bo‘lmaydi'), asosNomi: t('norma'), haqiqiyNomi: t('chiqarilgan'), r: r.faktsiz },
  ];
  const zarar: Son = arzon.tur === 'tayyor' ? arzon.d.zarar : null;
  // Xulosa eng katta pul yo'qotishi haqida; to'rt ro'yxat bir-biriga qo'shilmaydi (bitta material ikkitasida turishi mumkin).
  const nomzod = [
    { summa: zarar, matn: () => t('F-2 da material haqiqiy narxidan arzon yopilgan: {pul} zarar.', { pul: som(zarar as number) }), kim: arzon.tur === 'tayyor' ? arzon.d.arzon[0]?.nomi : undefined, amal: t('Qatorlarni ko‘rish'), yol: '/admin/taminot-nazorat' },
    { summa: r.ortiq_sarf.summa, matn: () => t('Material normadan ko‘p sarflangan: {pul}.', { pul: som(r.ortiq_sarf.summa as number) }), kim: r.ortiq_sarf.top[0]?.nomi, amal: t('M-29 ni tekshirish'), yol: m29(r.ortiq_sarf) },
    { summa: r.ortiq_olingan.summa, matn: () => t('Material smetadan ko‘p olingan: {pul}.', { pul: som(r.ortiq_olingan.summa as number) }), kim: r.ortiq_olingan.top[0]?.nomi, amal: t('Xaridni ko‘rish'), yol: '/admin/xarid' },
    { summa: r.kam_sarf.summa, matn: () => t('Ishlatilgan material hisobdan chiqarilmagan: {pul}.', { pul: som(r.kam_sarf.summa as number) }), kim: r.kam_sarf.top[0]?.nomi, amal: t('M-29 qilish'), yol: m29(r.kam_sarf) },
  ].filter((n) => (n.summa ?? 0) > 0);
  const tartib = [...nomzod].sort((a, b) => (b.summa as number) - (a.summa as number));
  const narxsizFarq = bolimlar.some((b) => b.r.soni > 0);
  const bosh = tartib[0]?.matn()
    ?? (x.qamrov.solishtirildi === 0 ? t('Solishtirib bo‘lmadi: smetadagi materiallarga mos ombor yozuvi yo‘q.')
      : narxsizFarq ? t('Miqdorda farq bor, lekin narxi kiritilmagan — summasi noma’lum.') : t('Material smeta va normaga mos: katta farq topilmadi.'));
  const q = x.qamrov;
  return {
    bosh, ikkinchi: tartib.length > 1 ? tartib.slice(1).map((n) => n.matn()).join(' ') : null, bolimlar,
    birinchi: tartib[0] ? { matn: tartib[0].kim ?? '', amal: tartib[0].amal, yol: tartib[0].yol } : null,
    izohlar: [
      ...(arzon.tur === 'kutilmoqda' ? [t('F-2 da arzon yopilgan qatorlar hali tekshirilmoqda')] : []),
      ...(arzon.tur === 'xato' ? [t('F-2 da arzon yopilgan qatorlarni tekshirib bo‘lmadi')] : []),
      ...(arzon.tur === 'narx_yoq' ? [t('Haqiqiy narx yozilmagan, shuning uchun F-2 arzon yopilganini bilib bo‘lmaydi')] : []),
      ...(q.narxsiz_kirim_soni > 0 ? [t('{n} ta kirimda narx yo‘q — summalar haqiqiydan kam', { n: q.narxsiz_kirim_soni })] : []),
      ...(q.kirimsiz_soni > 0 ? [t('{n} ta materialda ish bajarilgan, lekin ombor kirimi yozilmagan', { n: q.kirimsiz_soni })] : []),
      ...(q.topilmadi_soni > 0 ? [t('{n} ta olingan material smetada shu nom bilan topilmadi', { n: q.topilmadi_soni })] : []),
      ...(q.birlik_boshqa_soni > 0 ? [t('{n} ta materialning birligi smetadagidan boshqa — solishtirilmadi', { n: q.birlik_boshqa_soni })] : []),
    ],
  };
}

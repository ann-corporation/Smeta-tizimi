/** «Kim kechiktiryapti» — server javobidan xulosa (docs/NAZORAT_2.md §1). Toza funksiya. Javobgar yozilmagan bo'lsa ism taxmin qilinmaydi. */
import { t } from '../../i18n/til';
import type { Bosqich, KechikishXom, KechIshXom, KimXom, Son } from './turlar';

type BosqichTa = { nom: () => string; amal: () => string; yol: string; obyektli?: boolean };
export const BOSQICH: Record<Bosqich, BosqichTa> = {
  topshiriq: { nom: () => t('Topshiriq bajarilmagan'), amal: () => t('Topshiriqni ochish'), yol: '/admin/topshiriqlar' },
  topshiriq_qabul: { nom: () => t('Bajarilgan topshiriq qabul qilinmagan'), amal: () => t('Topshiriqni ochish'), yol: '/admin/topshiriqlar' },
  murojaat: { nom: () => t('Murojaatga javob berilmagan'), amal: () => t('Murojaatni ochish'), yol: '/admin/murojaatlar' },
  imzo: { nom: () => t('Hujjat imzolanmagan'), amal: () => t('Hujjatni ochish'), yol: '/admin/hujjat-aylanish' },
  taqdim: { nom: () => t('Yuborilgan hujjat ko‘rib chiqilmagan'), amal: () => t('Hujjatni ochish'), yol: '/admin/murojaatlar' },
  m29: { nom: () => t('M-29 tasdiqlanmagan'), amal: () => t('M-29 ni ochish'), yol: '/admin/m29', obyektli: true },
  f2_tasdiq: { nom: () => t('F-2 tasdiqlanmagan'), amal: () => t('F-2 ni ochish'), yol: '/admin/f2-tayyorlash', obyektli: true },
  zayavka_tasdiq: { nom: () => t('Zayavka tasdiqlanmagan'), amal: () => t('Zayavkani ochish'), yol: '/admin/xarid' },
  xarid: { nom: () => t('Zayavka bo‘yicha xarid qilinmagan'), amal: () => t('Zayavkani ochish'), yol: '/admin/xarid' },
  yetkazish: { nom: () => t('Olingan material kelmagan'), amal: () => t('Xaridni ochish'), yol: '/admin/xarid' },
  yetkazuvchi_tolov: { nom: () => t('Kelgan materialga to‘lanmagan'), amal: () => t('Xaridni ochish'), yol: '/admin/xarid' },
  f2_yoq: { nom: () => t('Ish bajarilgan, F-2 qilinmagan'), amal: () => t('F-2 tayyorlash'), yol: '/admin/f2-tayyorlash', obyektli: true },
  f3_yoq: { nom: () => t('F-2 tasdiqlangan, F-3 berilmagan'), amal: () => t('F-3 chiqarish'), yol: '/admin/nakopitelniy', obyektli: true },
  buyurtmachi_tolov: { nom: () => t('F-3 berilgan, buyurtmachi to‘lamagan'), amal: () => t('Qarzni ko‘rish'), yol: '/admin/qarzdorlik' },
};
export const BOSQICHLAR = Object.keys(BOSQICH) as Bosqich[];

const ROL: Record<string, () => string> = {
  pto: () => t('PTO'), bugalter: () => t('Buxgalter'), taminot: () => t('Ta’minot bo‘limi'), f2_tekshiruvchi: () => t('F-2 ni tekshiruvchi'),
  f2_tasdiqlovchi: () => t('F-2 ni tasdiqlovchi'), zayavka_tasdiqlovchi: () => t('Zayavkani tasdiqlovchi'),
};
export const kimNomi = (x: Pick<KimXom, 'kim_tur' | 'kim'>): string => (x.kim_tur === 'noaniq' || !x.kim ? t('Javobgar yozilmagan') : x.kim_tur === 'rol' ? ROL[x.kim]?.() ?? x.kim : x.kim);
export const kimTuri = (x: Pick<KimXom, 'kim_tur'>): string | null => (x.kim_tur === 'rol' ? t('ism tizimda yozilmagan') : x.kim_tur === 'kompaniya' ? t('tashkilot') : null);

export type KechIsh = { kalit: string; nom: string; bosqich: string; obyekt: string | null; kech: Son; muddatli: boolean; summa: Son; qqsBilan: Son; amal: string; yol: string };
export type KimQator = { kalit: string; nom: string; tur: string | null; kechikkan: number; ochiq: number; sanasiz: number; engKun: number; ishlar: KechIsh[] };
export type KechikishNatija = { bosh: string; ikkinchi: string | null; izohlar: string[]; kimlar: KimQator[]; birinchi: { matn: string; amal: string; yol: string } | null; normalar: { nom: string; kun: number }[] };

function ishga(x: KechIshXom, i: number): KechIsh {
  const b = BOSQICH[x.bosqich];
  // F-2/F-3 ishida nom — obyektning o'zi: ikki marta yozilmaydi.
  const nom = x.nom?.trim() || b.nom();
  return { kalit: `${x.bosqich}:${i}`, nom, bosqich: b.nom(), obyekt: x.obyekt && x.obyekt !== nom ? x.obyekt : null, kech: x.kech, muddatli: x.muddat != null, summa: x.summa, qqsBilan: x.summa_qqs_bilan,
    amal: b.amal(), yol: b.obyektli && x.obyekt_id ? `${b.yol}?obyekt=${x.obyekt_id}` : b.yol };
}

export function kechikishHisobla(x: KechikishXom): KechikishNatija {
  const kimlar = x.kimlar.map((k) => ({ kalit: `${k.kim_tur}:${k.kim ?? ''}`, nom: kimNomi(k), tur: kimTuri(k), kechikkan: k.kechikkan, ochiq: k.ochiq, sanasiz: k.sanasiz, engKun: k.eng_kun,
    ishlar: k.ishlar.filter((i) => BOSQICH[i.bosqich] && (i.kech == null || i.kech > 0)).map(ishga) }));
  const eng = kimlar[0]?.kechikkan ? kimlar[0] : null; const ish = eng?.ishlar[0];
  const bosh = x.jami.kechikkan > 0
    ? t('{k} ta ish kechikyapti, {n} ta odam yoki tomonda.', { k: x.jami.kechikkan, n: x.jami.kim_soni })
    : x.jami.sanasiz > 0 ? t('Kechikkan ish topilmadi, lekin ba’zi ishda sana yozilmagan.')
      : x.jami.ochiq > 0 ? t('Hech kim kechiktirmayapti: {n} ta ochiq ishning hammasi vaqtida.', { n: x.jami.ochiq }) : t('Ochiq ish yo‘q.');
  return {
    bosh,
    ikkinchi: eng && ish ? t('Eng uzoq: {kim}, {n} kun. {ish}.', { kim: eng.nom, n: eng.engKun, ish: ish.nom === ish.bosqich ? ish.nom : `${ish.bosqich} — ${ish.nom}` }) : null,
    izohlar: [
      ...(x.jami.sanasiz > 0 ? [t('{n} ta ishda sana yo‘q — kechikkanini bilib bo‘lmaydi', { n: x.jami.sanasiz })] : []),
      ...(x.f2_yoq_qolgan > 0 ? [t('Yana {n} ta obyektda F-2 qilinmagan ish bor (summasi kichikroq), kechikkani bu yerda tekshirilmadi', { n: x.f2_yoq_qolgan })] : []),
      ...(x.f2_nomalum > 0 ? [t('{n} ta obyektda bajarilgan ish summasi noma’lum — F-2 kechikkani aniqlanmadi', { n: x.f2_nomalum })] : []),
      ...(x.kimlar.length >= 60 ? [t('Eng ko‘p kechiktirgan 60 tasi ko‘rsatildi')] : []),
    ],
    kimlar, birinchi: eng && ish ? { matn: eng.nom, amal: ish.amal, yol: ish.yol } : null,
    normalar: BOSQICHLAR.filter((b) => x.normalar[b] != null).map((b) => ({ nom: BOSQICH[b].nom(), kun: x.normalar[b] as number })),
  };
}

/** Yordamchi taklif qiladigan director savollari: ruxsati yo'q rolga ko'rsatilmaydi. Har biri `intent.ts` da taniladi (testda tekshiriladi, ru tarjimasi ham). */
import { NAZORAT_RUXSAT } from './korinishlar';
import type { NazoratNom } from './intent';

export const NAZORAT_SAVOLLARI: ReadonlyArray<readonly [string, NazoratNom]> = [
  ['Pul qayerda qotib qolgan?', 'pul_qotgan'],
  ['Qaysi obyekt zararda va nega?', 'obyekt_zarar'],
  ['Kim kechiktiryapti?', 'kim_kechiktiryapti'],
  ['Material smeta va haqiqat farqi qancha?', 'material_farq'],
  ['Bu oyga qancha pul kerak?', 'oy_kerak'],
  ['Qaysi yetkazib beruvchi qimmatlashtirdi?', 'taminot_narx'],
  ['Nechta kirim narxsiz?', 'taminot_narx'],
  ['Imzo kutayotgan hujjatlar bormi?', 'imzo_nazorat'],
  ['PTO hujjat qarzi qancha?', 'pto_qarz'],
];

/** Imzo nazorati rolni serverda tekshiradi - taklif faqat rahbar rollariga xos ruxsat bilan. */
export const nazoratSavollari = (ruxsatlar: readonly string[] | null | undefined): string[] =>
  NAZORAT_SAVOLLARI.filter(([, nom]) => ruxsatlar && (nom === 'imzo_nazorat' ? ruxsatlar.includes('financial.read') : NAZORAT_RUXSAT[nom].every((p) => ruxsatlar.includes(p)))).map(([s]) => s);

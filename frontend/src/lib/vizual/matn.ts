/** Rasmdagi yozuvlar va rasmning so'z bilan ifodasi (ekran o'qigich va yordamchi uchun bitta matn). */
import { t } from '../../i18n/til';
import { hajmMatni, NBSP, NOMALUM } from '../format-yagona';
import type { Son, VizualModel } from './turlar';

const BIRLIK: readonly (readonly [number, () => string])[] = [[1e9, () => t('mlrd')], [1e6, () => t('mln')], [1e3, () => t('ming')]];
/** Rasmdagi qisqa raqam, uchta muhim xona: «1,24 mlrd». Aniq raqam tafsilotda. Brauzerning compact formati o'zbekchada «1.24G» beradi, shuning uchun birlik o'zimizdan. */
export function qisqa(v: Son): string {
  if (v == null || !Number.isFinite(v)) return NOMALUM;
  const m = Math.abs(v), b = BIRLIK.find(([n]) => m >= n * 0.9995), x = b ? m / b[0] : m;
  return `${v < 0 ? '−' : ''}${hajmMatni(x, x >= 99.95 ? 0 : x >= 9.995 ? 1 : 2)}${b ? NBSP + b[1]() : ''}`;
}
export const qisqaSom = (v: number): string => `${qisqa(Math.abs(v))} ${t('so‘m')}`;
export const ishorali = (v: Son): string => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${qisqa(Math.abs(v))}`);

const q = (nom: string, matn: string) => `${nom}: ${matn}`;
const son = (v: Son) => (v == null ? t('noma’lum') : qisqa(v));

export function modelMatni(m: VizualModel): string {
  switch (m.tur) {
    case 'ulush': return `${m.nom}. ${[...m.qismlar.map((x) => q(x.nom, son(x.qiymat))), ...(m.nomalumBor ? [t('yana noma’lum qismi bor')] : [])].join('; ')}.`;
    case 'ustunlar': return `${m.nom}. ${m.qatorlar.map((x) => q(x.nom, son(x.qiymat))).join('; ')}.`;
    case 'sharshara': return `${m.nom}. ${m.qadamlar.map((x) => q(x.nom, x.turi === 'jami' ? son(x.qiymat) : ishorali(x.qiymat))).join('; ')}.`;
    case 'kechikish': return `${m.nom}. ${m.qatorlar.map((x) => q(x.nom, x.engKun > 0 ? t('{n} kun', { n: x.engKun }) : t('sanasi yo‘q'))).join('; ')}.`;
    case 'juft': return `${q(m.asosNomi, son(m.asos))}; ${q(m.haqiqiyNomi, son(m.haqiqiy))}${m.birlik ? ` (${m.birlik})` : ''}.`;
    case 'oylar': return `${m.nom}. ${m.oylar.map((x) => q(`${x.oy.slice(5, 7)}.${x.oy.slice(0, 4)}`, son(x.qiymat))).join('; ')}.`;
    case 'qoplama': return `${q(t('Kerak'), son(m.kerakJami))} (${m.kerak.map((x) => q(x.nom, son(x.qiymat))).join('; ')}). ${q(m.borNomi, son(m.bor))}.${m.yetmaydi ? ` ${q(t('Yetmaydi'), son(m.yetmaydi))}.` : ''}`;
  }
}

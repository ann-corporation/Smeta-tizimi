/** Server pul tekshiruvi javoblari (20270228140000): KASSA_MANFIY (qat'iy) va BANK_MANFIY_OGOH (tasdiq bilan). */
import { t } from '../../i18n/til';

export type PulJavob = { code?: string; hisob?: unknown; sana?: unknown; mavjud?: unknown; summa?: unknown };

/** Server soni (numeric) → ko'rinish; kelmagan bo'lsa «noma'lum» (0 emas). */
export function pulSon(v: unknown): string {
  return v == null || !Number.isFinite(Number(v)) ? t('noma’lum') : Number(v).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
}

const kun = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10).split('-').reverse().join('.') : '—');

/** Summa maydoni ostida ko'rsatiladigan xabar; boshqa kodda null. */
export function kassaYetmaydiMatni(r: PulJavob | null | undefined): string | null {
  if (r?.code !== 'KASSA_MANFIY') return null;
  return t('Kassada mablag‘ yetmaydi: {hisob} hisobida {sana} holatiga {mavjud} so‘m bor. Summani kamaytiring yoki avval kirim orderini yozing.', { hisob: String(r.hisob ?? ''), sana: kun(r.sana), mavjud: pulSon(r.mavjud) });
}

export function bankManfiyMatni(r: PulJavob): string {
  return t('{hisob} bank hisobida {mavjud} so‘m bor, chiqim {summa} so‘m: qoldiq manfiyga tushadi. Ko‘chirma to‘liq kiritilmagan bo‘lsagina saqlang.', { hisob: String(r.hisob ?? ''), mavjud: pulSon(r.mavjud), summa: pulSon(r.summa) });
}

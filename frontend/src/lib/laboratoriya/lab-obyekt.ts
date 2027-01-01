/** Laborant uchun obyektlar: o'z kompaniyasiniki (o'z laboratoriyasi) va pudratchilar ochgani bitta ro'yxatda. */
import { labObyektlarOl, ozObyektlarOl, type LabJavob, type LabObyekt } from '../../api/t2-lab-sorov';
import { t } from '../../i18n/til';

export const obyektKaliti = (o: Pick<LabObyekt, 'aloqa_id' | 'obyekt_id'>): string => `${o.aloqa_id}:${o.obyekt_id}`;
export const obyektNomi = (o: LabObyekt): string => `${o.obyekt_nom} · ${o.oz ? t('o‘z obyektimiz') : o.pudratchi_nom}`;

/** O'z ro'yxati o'qilmasa (server yangilanmagan) avvalgidek faqat hamkor obyektlari qoladi. */
export async function barchaObyektlarOl(kompaniyaId: number): Promise<LabJavob<LabObyekt[]>> {
  const [h, o] = await Promise.all([labObyektlarOl(kompaniyaId), ozObyektlarOl(kompaniyaId)]);
  if (!h.ok) return h;
  return { ok: true, natija: [...(o.ok ? o.natija : []), ...h.natija] };
}

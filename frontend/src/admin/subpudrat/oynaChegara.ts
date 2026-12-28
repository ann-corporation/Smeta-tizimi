/**
 * Subpudrat ko'zgu obyekti: ajratilgan hajm — shartnoma hajmi. Undan ortiq fakt saqlanmaydi; o'rniga shu ortiqcha bilan
 * to'ldirilgan qo'shimcha kelishuv taklif qilinadi. Oddiy (o'z) obyektga tegmaydi. Server ham rad etadi (20270302110000).
 */
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { qamrovlarOl } from './api';

export type Oshgan = { nom: string; jami: number };

/** `true` — saqlash to'xtatiladi. */
export async function oynaChegarasi(kompaniyaId: number | null, obyektId: number, oshganlar: Oshgan[]): Promise<boolean> {
  if (kompaniyaId == null || !oshganlar.length) return false;
  const r = await qamrovlarOl(kompaniyaId);
  if (!r.ok) return false;
  const q = r.natija.find((x) => x.tomon === 'sp' && x.oyna_obyekt_id === obyektId && x.holat === 'imzolangan');
  if (!q) return false;
  const b = oshganlar[0];
  const matn = t('«{nom}»: kelishilgan hajmdan ortiq saqlanmaydi. Qo‘shimcha kelishuv so‘raysizmi?', { nom: b.nom });
  toast(t('Saqlanmadi: kelishilgan hajmdan oshib ketdi.'), 'warn');
  if (await tasdiqSora({ matn })) {
    const p = new URLSearchParams({ bolim: 'kelishuv', id: String(q.id), qk_nom: b.nom, qk_hajm: String(b.jami) });
    window.location.assign(`/admin/subpudrat?${p.toString()}`);
  }
  return true;
}

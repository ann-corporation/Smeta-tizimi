import { Link, useInRouterContext } from 'react-router-dom';
import { t } from '../../i18n/til';
import { hujjatYol } from '../../lib/buxgalteriya/hisob';

type Qator = { manba_tur: string; manba_id: number | null; obyekt_id?: number | null; hujjat: string | null; izoh: string | null };

export const hujjatManzil = (p: Qator) => hujjatYol(p.manba_tur, p.manba_id, p.obyekt_id);

/** Hujjat raqami: aniq havola bo'lsa — o'sha hujjat; bo'lmasa ro'yxat ochilishi aytiladi. */
export function HujjatHavola({ p }: { p: Qator }) {
  const router = useInRouterContext();
  const m = hujjatManzil(p);
  const matn = p.hujjat ?? p.izoh ?? '—';
  if (!m || !router) return <>{matn}</>;
  return <Link to={m.yol} className="text-accent underline" title={m.aniq ? t('Hujjatga o‘tish') : t('Hujjat ro‘yxatini ochish (aynan shu hujjatga havola yo‘q)')}>{matn}</Link>;
}

/**
 * BoshHolatYol — bo'sh holatda «nima qilish kerak» + BITTA aniq tugma (sotuvga tayyorlash, 2026-12-14).
 * Asosiy oqim sahifalarida (Fakt, F-2, F-3) obyekt/smeta/fakt yo'q bo'lganda foydalanuvchi berk ko'chada qolmasin.
 * Matn va tugma chaqiruvchidan keladi (t() bilan tarjima qilinadi); yo'l — ichki marshrut (to'liq sahifa qayta yuklanmaydi).
 */
import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Info } from 'lucide-react';
import { t } from '../../i18n/til';
import { SubObyektsizKontekst } from '../../qobiq/subpudratchi/SubEslatma';

export function BoshHolatYol({ matn, tugma, yol, testId }: { matn: string; tugma: string; yol: string; testId?: string }) {
  /* O'z obyekti yo'q subpudratchiga «obyekt oching va smeta yuklang» deyilmaydi: tepada o'z izohi turadi. */
  if (useContext(SubObyektsizKontekst)) return null;
  return (
    <section className="fz-note fz-note--info items-center" data-testid={testId}>
      <Info aria-hidden="true" />
      <span className="flex-1">{t(matn)}</span>
      <Link to={yol} className="fz-btn fz-btn--sm fz-btn--primary">{t(tugma)}<ArrowRight size={14} aria-hidden="true" /></Link>
    </section>
  );
}

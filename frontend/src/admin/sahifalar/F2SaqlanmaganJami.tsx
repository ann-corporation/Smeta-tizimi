import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import type { F2ServerJami } from '../../umumiy/ui/useF2QoralamaServerJami';
import type { KatKesim } from '../../lib/ustamali-summa';
import { t } from '../../i18n/til';
import type { F2QoralamaFarq } from '../../lib/f2-qoralama-saqlanmagan';

/**
 * F-2 oynasi jami: SERVER yadrosi (saqlanmagan qoralama preview) - QQS bilan / ustamali / ustamasiz alohida (SummaJuft paket yo'li).
 * Server javobi bo'lmasa (xato) - eski ekran hisobi faqat KO'RSATISH uchun, «taxminiy» belgisi bilan; u hech qayerga yozilmaydi.
 */
export function F2SaqlanmaganJami({ server, saqlanmagan, obyektId, kompaniyaId, ustamasiz, katKesim, className, kichik, saqlangan, farq }: {
  server: F2ServerJami; saqlanmagan: boolean; obyektId: number; kompaniyaId?: number | null;
  ustamasiz: number | null; katKesim: KatKesim | null; className?: string; kichik?: boolean;
  /** Ochilgan qoralamaning bazadagi qator summalari yig'indisi (ustamasiz); summasiz qatorlar alohida sanaladi. */
  saqlangan?: { jami: number | null; nomalum: number } | null;
  /** Saqlangan aktdan farq qaysi qatorlarda (sanoq). */
  farq?: F2QoralamaFarq | null;
}) {
  const serverdan = server.holat !== 'xato' && server.paket != null;
  return (
    <div className="flex flex-col items-end gap-1" data-testid="f2-server-jami" data-holat={server.holat}>
      {serverdan
        ? <SummaJuft paket={server.paket} className={className} kichik={kichik} />
        : <SummaJuft obyektId={obyektId} kompaniyaId={kompaniyaId} ustamasiz={ustamasiz} katKesim={katKesim} className={className} kichik={kichik} />}
      <div className="flex flex-wrap items-center justify-end gap-1.5 text-[11px] text-text-mute">
        {saqlanmagan && <span className="fz-chip" data-testid="f2-saqlanmagan-nishon" title={t('Bu jami hali saqlanmagan qoralamadan, server hisobi bilan')}>{t('saqlanmagan')}</span>}
        {server.holat === 'hisoblanmoqda' && <span role="status">{t('server hisoblamoqda…')}</span>}
        {server.holat === 'xato' && <span role="status" className="text-warn" title={server.xato ?? undefined}>{t('server hisobi yo‘q — taxminiy')}</span>}
      </div>
      {saqlanmagan && saqlangan && saqlangan.jami != null && (
        <div className="max-w-xs text-right text-[11px] text-text-mute" data-testid="f2-saqlangan-jami">
          {t('Saqlangan aktda (ustamasiz): {s}. Yuqoridagi son — tahrirdagi qatorlardan; «Saqlash» bosilmaguncha akt o‘zgarmaydi.', { s: saqlangan.jami.toLocaleString('ru-RU', { minimumFractionDigits: 2 }) })}
          {saqlangan.nomalum > 0 ? ' ' + t('{n} qatorda summa yo‘q.', { n: saqlangan.nomalum }) : ''}
          {farq && <span className="block" data-testid="f2-farq-sababi">{t('Farq: qo‘shilgan {a}, olingan {b}, hajmi {c}, narxi {d}, faqat summasi {e} qatorda.', { a: farq.qoshilgan, b: farq.olingan, c: farq.hajm, d: farq.narx, e: farq.summa })}</span>}
        </div>
      )}
    </div>
  );
}

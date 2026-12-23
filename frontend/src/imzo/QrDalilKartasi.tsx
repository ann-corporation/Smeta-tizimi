/**
 * QrDalilKartasi - QR natijasidagi IMZO YO'LI: kim (ism, lavozim, tashkilot), qachon (sana va soat), qanday, kim hali yo'q; nusxani kim va qachon chiqargan.
 * Ma'lumot serverdan tayyor keladi (lib/imzo/qr-dalil.ts); bu yerda hech narsa hisoblanmaydi va to'ldirilmaydi: yozilmagan vaqt «yozilmagan» deb aytiladi.
 */
import { CheckCircle2, CircleDashed, Clock, FileText, XCircle } from 'lucide-react';
import { t } from '../i18n/til';
import type { QadamHolat, QrImzoYoli, QrQadamYoli } from '../lib/imzo/qr-dalil';
import { sanaMatni } from '../lib/imzo/qr-varaq';
import { pulMatni } from '../lib/format-yagona';

const BELGI: Readonly<Record<QadamHolat, { Ikon: typeof Clock; rang: string }>> = {
  bajarildi: { Ikon: CheckCircle2, rang: 'var(--ok, #1a7f37)' }, navbatda: { Ikon: Clock, rang: 'var(--warn, #9a6700)' }, kutilmoqda: { Ikon: CircleDashed, rang: 'var(--text-dim, #656d76)' },
  qogozda: { Ikon: FileText, rang: 'var(--text-dim, #656d76)' }, rad: { Ikon: XCircle, rang: 'var(--danger, #cf222e)' }, yaroqsiz: { Ikon: XCircle, rang: 'var(--danger, #cf222e)' },
};
const kunMatni = (s: string) => s.split('-').reverse().join('.');
const vaqtMatni = (q: QrQadamYoli): string | null =>
  q.vaqt ? sanaMatni(q.vaqt) : q.sana ? kunMatni(q.sana) + ', ' + t('soati yozilmagan') : q.holat === 'bajarildi' || q.holat === 'rad' ? t('vaqti yozilmagan') : null;

export function DalilKartasi({ y }: { y: QrImzoYoli }) {
  return (
    <section aria-labelledby="qr-dalil" className="rounded-lg border p-4 flex flex-col gap-3" style={{ background: 'var(--surface, #fff)', borderColor: 'var(--border, #d0d7de)' }}>
      <h2 id="qr-dalil" className="text-[15px] font-semibold m-0">{t('Kim va qachon imzolagan')}</h2>
      <p className="m-0 text-[13px]" data-yoli={y.holat}>{t(y.matn)}</p>
      {y.qadamlar.length > 0 && (
        <ol className="m-0 p-0 list-none flex flex-col gap-3">
          {y.qadamlar.map((q, i) => {
            const b = BELGI[q.holat] ?? BELGI.kutilmoqda; const vaqt = vaqtMatni(q); const kim = [q.kim, q.rol && t(q.rol), q.tashkilot].filter(Boolean).join(' · ');
            return (
              <li key={i} data-holat={q.holat} className="flex gap-2 text-[13px]">
                <b.Ikon size={18} aria-hidden="true" className="shrink-0 mt-px" style={{ color: b.rang }} />
                <span className="min-w-0 flex flex-col gap-0.5 break-words">
                  <strong className="font-semibold">{t(q.nom)}{q.holat !== 'bajarildi' && <span style={{ color: b.rang }}>: {t(q.holat_nom)}</span>}</strong>
                  {kim && <span>{kim}</span>}
                  {vaqt && <span>{vaqt}</span>}
                  {q.muddat && !q.vaqt && <span>{t('Muddat')}: {sanaMatni(q.muddat)}</span>}
                  {q.usul && <span style={{ color: 'var(--text-dim, #656d76)' }}>{t(q.usul)}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {y.chiqargan.vaqt && (
        <p className="m-0 text-[13px] border-t pt-3" style={{ borderColor: 'var(--border, #d0d7de)' }}>
          {t('Nusxani chiqargan')}: {[y.chiqargan.kim, y.chiqargan.tashkilot, sanaMatni(y.chiqargan.vaqt)].filter(Boolean).join(' · ')}
        </p>
      )}
      {y.yol.length > 0 && <p className="m-0 text-[13px]">{t('Qayerga tegishli')}: {y.yol.map((q) => q.nom).join(' › ')}</p>}
      {y.summa && <p className="m-0 text-[13px]">{t(y.summa.nom)}: <strong>{pulMatni(y.summa.qiymat)}</strong></p>}
    </section>
  );
}

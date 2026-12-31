import { useEffect, useMemo, useState } from 'react';
import { t } from '../../i18n/til';
import { m29IziOl, type M29IziChiqim } from '../../api/t2-m29';
import type { M29Natija, M29Sinonim } from '../../lib/m29';
import { m29IshKesimi, type M29IshFakt, type M29IshSabab } from '../../lib/m29/ishlar';
import { ErrorState, LoadingState } from '../../umumiy/ui/tizim';

const fmt = (x: number) => x.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
const SABAB: Record<M29IshSabab, string> = {
  taqsimlanmagan: 'Bitta chiqim bir nechta ishga yozilgan, taqsimi kiritilmagan',
  boglanmagan: 'Bu materialda ishga bog‘lanmagan chiqim bor',
  chiqim_yoq: 'Bu ishga chiqim yozilmagan',
};
const SAHIFA = 50;

function Fakt({ f, birlik }: { f: M29IshFakt; birlik: string | null }) {
  if (f.fakt != null) return <>{fmt(f.fakt)}</>;
  if (!f.sabab) return <span className="text-text-mute">—</span>;
  return <span className="text-text-mute" title={t(SABAB[f.sabab])}>{t('noma’lum')}{f.kamida != null && <small className="block">{t('kamida {n} {b}', { n: fmt(f.kamida), b: birlik ?? '' })}</small>}</span>;
}
function Farq({ x }: { x: number | null }) {
  if (x == null) return <span className="text-text-mute">—</span>;
  return <span className={x > 1e-9 ? 'text-danger' : x < -1e-9 ? 'text-ok' : 'text-text-dim'}>{fmt(Math.abs(x))}{Math.abs(x) > 1e-9 && <small className="ml-1">{x > 0 ? t('ortiqcha') : t('tejaldi')}</small>}</span>;
}

/** M-29 ishlar bo'yicha: norma ↔ fakt. Fakt faqat M-29 chiqimining smeta qatoriga bog'lanishidan; taqsimlanmagani — «noma'lum». */
export function M29IshKesimiKorinish({ kompaniyaId, obyektId, natija, sinonimlar }: { kompaniyaId: number; obyektId: number; natija: M29Natija; sinonimlar?: readonly M29Sinonim[] | null }) {
  const [izi, setIzi] = useState<M29IziChiqim[] | null | undefined>(undefined);
  const [urinish, setUrinish] = useState(0);
  const [soni, setSoni] = useState(SAHIFA);
  const [qidir, setQidir] = useState('');
  useEffect(() => {
    let faol = true;
    setIzi(undefined);
    void m29IziOl({ kompaniyaId, obyektId }).then((r) => { if (faol) setIzi(r.ok ? r.natija.chiqimlar : null); }, () => { if (faol) setIzi(null); });
    return () => { faol = false; };
  }, [kompaniyaId, obyektId, urinish]);
  const ishlar = useMemo(() => (izi ? m29IshKesimi(natija, izi, sinonimlar ?? []) : []), [natija, izi, sinonimlar]);
  const korinadi = useMemo(() => {
    const q = qidir.trim().toLowerCase();
    return q ? ishlar.filter((g) => `${g.kod ?? ''} ${g.nom} ${g.materiallar.map((m) => m.nom).join(' ')}`.toLowerCase().includes(q)) : ishlar;
  }, [ishlar, qidir]);
  if (izi === undefined) return <LoadingState rows={6} columns={5} />;
  if (izi === null) return <ErrorState reason={t('Material izi o‘qilmadi.')} onRetry={() => setUrinish((x) => x + 1)} />;
  return (
    <section className="space-y-2" aria-label={t('Ishlar bo‘yicha')} data-testid="m29-ishlar">
      <p className="m-0 text-[12px] text-text-mute">{t('Fakt — faqat ishga bog‘langan M-29 chiqimlaridan. Taqsimlanmagan chiqim ishlarga bo‘lib yuborilmaydi — «noma’lum» deb ko‘rsatiladi.')}</p>
      <input type="search" value={qidir} onChange={(e) => { setQidir(e.target.value); setSoni(SAHIFA); }} aria-label={t('Ish yoki material qidirish')} placeholder={t('Ish yoki material qidirish')} className="h-11 w-full px-3 text-[14px] sm:max-w-sm" />
      {!korinadi.length && <p className="fz-note fz-note--info">{t('Tasdiqlangan F-2 bo‘yicha ish topilmadi.')}</p>}
      {korinadi.length > 0 && (
        <div className="fz-table-wrap max-h-[70vh]">
          <table className="fz-table min-w-[860px]">
            <thead>
              <tr><th rowSpan={2}>{t('Ish / material')}</th><th rowSpan={2}>{t('Birlik')}</th><th colSpan={3} className="text-center">{t('Shu oy')}</th><th colSpan={3} className="text-center">{t('Boshidan beri')}</th></tr>
              <tr>{['oy', 'jami'].flatMap((k) => [t('Norma'), t('Haqiqiy'), t('Farq')].map((nom) => <th key={k + nom} className="fz-c-num" style={{ top: 34 }}>{nom}</th>))}</tr>
            </thead>
            {korinadi.slice(0, soni).map((g) => (
              <tbody key={g.blId}>
                <tr className="fz-row-rz">
                  <td colSpan={2}>{g.kod && <span className="fz-c-shifr mr-1.5">{g.kod}</span>}{g.nom}</td>
                  <td colSpan={3} className="fz-c-num">{g.hajmOy != null ? t('hajm {n} {b}', { n: fmt(g.hajmOy), b: g.birlik ?? '' }) : ''}</td>
                  <td colSpan={3} className="fz-c-num">{g.hajmJami != null ? t('hajm {n} {b}', { n: fmt(g.hajmJami), b: g.birlik ?? '' }) : ''}</td>
                </tr>
                {g.materiallar.map((m) => (
                  <tr key={m.kalit}>
                    <td style={{ paddingLeft: 28 }}>{m.nom}</td>
                    <td className="fz-c-unit">{m.birlik}</td>
                    <td className="fz-c-num">{m.normaOy == null ? t('noma’lum') : fmt(m.normaOy)}</td>
                    <td className="fz-c-num"><Fakt f={m.oy} birlik={m.birlik} /></td>
                    <td className="fz-c-num"><Farq x={m.oy.farq} /></td>
                    <td className="fz-c-num">{m.normaJami == null ? t('noma’lum') : fmt(m.normaJami)}</td>
                    <td className="fz-c-num"><Fakt f={m.jami} birlik={m.birlik} /></td>
                    <td className="fz-c-num"><Farq x={m.jami.farq} /></td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {korinadi.length > soni && <button type="button" className="fz-btn min-h-[44px]" onClick={() => setSoni((x) => x + SAHIFA)}>{t('Yana ko‘rsatish ({n})', { n: korinadi.length - soni })}</button>}
    </section>
  );
}

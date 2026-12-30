/**
 * XAVF XABARLARI (mehnat muhofazasi muhandisi ekranining tepasi): qorovul va ishchi «Xavf ko'rdim» deb yozgani — rasmi, vaqti, joyi va kim aytgani bilan.
 * Xabar hodisa jurnaliga O'ZI o'tmaydi (egasi qarori): muhandis «Ko'rdim» deydi, «Bartaraf etildi» deb izoh bilan yopadi yoki MAVJUD hodisa shaklini xabardan
 * to'ldirilgan holda ochadi. Server bog'ni saqlaydi, shuning uchun bitta xabar ikki marta yozilmaydi. Bazada hali yo'q bo'lsa — blok chiqmaydi (darvoza lentasi qoladi).
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Eye } from 'lucide-react';
import { fotoManzili } from '../../api/t2-darvoza';
import { yangiOperationId } from '../../api/supabase';
import { hseOk, hseXato } from '../../api/t2-hse';
import { hseXabarlarOl, hseXabarYoz, type HseXabar, type HseXabarlar } from '../../api/t2-hse-xabar';
import { soat, toshkentKuni } from '../../lib/darvoza/mantiq';
import { matnSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { KorishHavola } from '../../umumiy/koruvchi/useKoruvchi';
import { t } from '../../i18n/til';
import { Blok } from './qismlar';

const KOP = 5;
const ROL: Readonly<Record<string, string>> = { qorovul: 'Qorovul', ishchi: 'Ishchi', usta: 'Usta', brigadir: 'Brigadir', haydovchi: 'Haydovchi' };
/** 'bugun 10:15' yoki '29.12 10:15' (Toshkent). */
export const xabarVaqti = (iso: string, hozir = Date.now()): string => {
  const kun = toshkentKuni(Date.parse(iso));
  return kun === toshkentKuni(hozir) ? t('bugun {s}', { s: soat(iso) }) : `${kun.slice(8)}.${kun.slice(5, 7)} ${soat(iso)}`;
};
export const hodisaYoli = (x: Pick<HseXabar, 'yozuvId' | 'obyektId'>): string => `/admin/hr?tab=mehnat&bolim=hodisa&obyekt=${x.obyektId}&xabar=${x.yozuvId}`;

export function HseXabarlarBloki({ kid }: { kid: number }) {
  const [d, setD] = useState<HseXabarlar | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState<number | null>(null);
  const [hammasi, setHammasi] = useState(false);
  const ol = useCallback(async () => {
    const r = await hseXabarlarOl(kid, null);
    if (r.ok) { setD(r); setXato(null); } else { setD(null); setXato(r.qollanmagan ? null : hseXato(r)); }
  }, [kid]);
  useEffect(() => { void ol(); }, [ol]);
  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') void ol(); };
    document.addEventListener('visibilitychange', f); window.addEventListener('online', f);
    return () => { document.removeEventListener('visibilitychange', f); window.removeEventListener('online', f); };
  }, [ol]);

  const javob = async (x: HseXabar, amal: 'korildi' | 'bartaraf') => {
    let izoh: string | null = null;
    if (amal === 'bartaraf') {
      izoh = await matnSora({ matn: t('Nima qilindi? Xabar bergan odam ham ko‘radi.'), tasdiqMatni: t('Bartaraf etildi'), majburiy: true, minUzunlik: 3, kopQator: true });
      if (izoh == null) return;
    }
    setBand(x.yozuvId);
    const r = await hseXabarYoz(kid, yangiOperationId(), x.yozuvId, amal, { izoh: izoh?.trim() || null });
    setBand(null);
    if (hseOk(r)) toast(amal === 'korildi' ? t('Belgilandi: xabar bergan odam ko‘rilganini biladi') : t('Xabar yopildi'), 'ok');
    else toast(t(hseXato(r)), 'danger', undefined, 8000);
    await ol();
  };

  if (xato) return <div role="alert" className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[14px] text-text"><span>{t('Xavf xabarlari ochilmadi: javobsiz xabar bo‘lishi mumkin.')} {t(xato)}</span><button type="button" className="fz-btn" onClick={() => void ol()}>{t('Qayta urinish')}</button></div>;
  if (!d) return null;
  const ochiq = d.xabarlar.filter((x) => x.holat === 'yangi' || x.holat === 'korildi');
  const yopiq = d.xabarlar.filter((x) => x.holat === 'bartaraf' || x.holat === 'hodisa');
  if (!d.xabarlar.length) return null;
  return (
    <Blok nom={t('Xavf haqida xabarlar')} yon={ochiq.length ? <b className="num text-[20px] text-danger" data-testid="xavf-soni">{d.ochiqSoni}</b> : undefined}>
      {!ochiq.length && <p className="m-0 flex items-center gap-2 text-[14px] text-text-dim"><CheckCircle2 size={18} className="text-ok" aria-hidden="true" />{t('Javobsiz xabar yo‘q.')}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {(hammasi ? ochiq : ochiq.slice(0, KOP)).map((x) => (
          <li key={x.yozuvId} data-testid="xavf-xabar" data-holat={x.holat} className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-3 ${x.holat === 'yangi' ? 'border-transparent bg-[var(--danger-soft)]' : 'border-border bg-surface'}`}>
            <div className="flex items-start gap-3">
              {x.foto ? <KorishHavola url={fotoManzili(kid, x.yozuvId)} nom="xavf.jpg"><img src={fotoManzili(kid, x.yozuvId)} alt={t('Xavf rasmi')} loading="lazy" className="h-20 w-20 shrink-0 rounded-[var(--radius-sm)] object-cover" /></KorishHavola>
                : <AlertTriangle size={24} className="mt-1 shrink-0 text-danger" aria-hidden="true" />}
              <div className="min-w-0 flex-1">
                <div className="text-[16px] font-semibold text-text">{x.matn}</div>
                <div className="text-[13px] text-text-dim">{[x.obyekt, xabarVaqti(x.vaqt), [x.kimRol && ROL[x.kimRol] ? t(ROL[x.kimRol]) : null, x.kim].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</div>
                {x.holat === 'korildi' && <div className="flex items-center gap-1 text-[13px] text-text-dim"><Eye size={14} aria-hidden="true" />{t('Ko‘rilgan, hali yopilmagan')}</div>}
              </div>
            </div>
            {d.yopaOladi && <div className="grid grid-cols-2 gap-2">
              <Link to={hodisaYoli(x)} className="fz-btn fz-btn--primary min-h-[48px] justify-center">{t('Hodisa ochish')}</Link>
              {x.holat === 'yangi' ? <button type="button" className="fz-btn min-h-[48px] justify-center" disabled={band != null} onClick={() => void javob(x, 'korildi')}>{t('Ko‘rdim')}</button>
                : <button type="button" className="fz-btn min-h-[48px] justify-center" disabled={band != null} onClick={() => void javob(x, 'bartaraf')}>{t('Bartaraf etildi')}</button>}
            </div>}
          </li>))}
      </ul>
      {ochiq.length > KOP && !hammasi && <button type="button" className="fz-btn min-h-[48px] justify-center" onClick={() => setHammasi(true)}>{t('Yana {n} ta', { n: ochiq.length - KOP })}</button>}
      {d.ochiqSoni > ochiq.length && <p className="m-0 text-[13px] text-warn">{t('Jami {n} ta javobsiz xabar bor, ro‘yxatda oxirgilari.', { n: d.ochiqSoni })}</p>}
      {yopiq.length > 0 && <details className="text-[14px]"><summary className="min-h-[44px] cursor-pointer py-2 text-text-dim">{t('Yopilgan xabarlar: {n}', { n: yopiq.length })}</summary>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">{yopiq.map((x) => (
          <li key={x.yozuvId} data-testid="xavf-yopiq" className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2"><span className="text-text">{x.matn}</span>
            <span className="block text-[13px] text-text-dim">{x.obyekt} · {xabarVaqti(x.vaqt)} · {x.holat === 'hodisa' ? <Link className="underline" to={hodisaYoli(x)}>{t('Hodisa {n}', { n: x.hodisaRaqam ?? '' })}</Link> : `${t('Bartaraf etildi')}: ${x.izoh ?? ''}`}</span></li>))}</ul></details>}
    </Blok>
  );
}

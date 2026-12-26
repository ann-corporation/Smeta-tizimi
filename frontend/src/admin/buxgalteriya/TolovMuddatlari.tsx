/**
 * Yetkazuvchilarga ochiq qarzlar va «to'lov muddati»: har hujjatga ixtiyoriy sana. «7 kunda to'lash kerak» shu sanalardan chiqadi.
 * Server funksiyasi yo'q bo'lsa — sababi yoziladi, 0 ko'rsatilmaydi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { Money } from '../../umumiy/ui/tizim';
import { yangiOperationId } from '../../api/supabase';
import { buxTolovMuddatOl, buxTolovMuddatYoz, type BuxTolovMuddat, type BuxTolovQarz } from '../../api/t2-bux-hisob';
import { MANBA_NOM } from '../../lib/buxgalteriya/hisob';
import { bugun, ddmmyyyy, kirit, td, th } from './yordamchi';

const urldanYetti = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('muddat') === '7';

export function TolovMuddatlari({ kid, versiya }: { kid: number; versiya: number }) {
  const [d, setD] = useState<BuxTolovMuddat | 'yoq' | null>(null);
  const [faqat7, setFaqat7] = useState(urldanYetti);
  const [och, setOch] = useState(urldanYetti);
  const [qoralama, setQoralama] = useState<Record<number, string>>({});
  const [band, setBand] = useState<number | null>(null);
  const ref = useRef<HTMLDetailsElement>(null);

  const yukla = useCallback(async () => {
    try {
      const r = await buxTolovMuddatOl(kid, bugun());
      setD(r.ok && Array.isArray(r.natija?.royxat) ? r.natija : 'yoq');
    } catch { setD('yoq'); }
  }, [kid]);
  useEffect(() => { void yukla(); }, [yukla, versiya]);
  useEffect(() => { if (d != null && urldanYetti()) ref.current?.scrollIntoView?.({ block: 'start' }); }, [d]);

  const saqla = async (q: BuxTolovQarz, sana: string) => {
    setBand(q.provodka_id);
    try {
      const r = await buxTolovMuddatYoz({ kompaniyaId: kid, provodkaId: q.provodka_id, muddat: sana || null, operationId: yangiOperationId() });
      if (!r.ok) { toast(r.error || t('Saqlab bo‘lmadi'), 'danger'); return; }
      toast(t('To‘lov muddati saqlandi'), 'ok');
      await yukla();
      setQoralama((x) => { const y = { ...x }; delete y[q.provodka_id]; return y; });
    } catch { toast(t('Saqlab bo‘lmadi'), 'danger'); } finally { setBand(null); }
  };

  const royxat = d && d !== 'yoq' ? d.royxat ?? [] : [];
  const korinadi = faqat7 ? royxat.filter((q) => q.hafta) : royxat;

  return (
    <details ref={ref} className="fz-panel" data-testid="tolov-muddatlari" open={och} onToggle={(e) => setOch(e.currentTarget.open)}>
      <summary className="cursor-pointer text-[13px] font-medium">{t('Yetkazuvchilarga qarz: to‘lov muddatlari')}{d && d !== 'yoq' && <span className="text-text-mute"> · {t('{n} ta', { n: royxat.length })}</span>}</summary>
      {d == null && <p className="text-[12px] text-text-mute">{t('Yuklanmoqda…')}</p>}
      {d === 'yoq' && <p className="text-[12px] text-text-mute">{t('to‘lov muddatlari manbasi hali yoqilmagan')}</p>}
      {d && d !== 'yoq' && (
        <div className="mt-2 space-y-2">
          <label className="flex items-center gap-2 text-[12px]"><input type="checkbox" checked={faqat7} onChange={(e) => setFaqat7(e.target.checked)} />{t('Faqat 7 kun ichida (muddati o‘tganlar bilan)')}</label>
          {korinadi.length === 0 ? <p className="text-[12px] text-text-mute">{faqat7 ? t('7 kun ichida to‘lanadigan hujjat yo‘q.') : t('Ochiq qarz yo‘q.')}</p> : (
            <div className="max-h-[50vh] overflow-auto">
              <table className="w-full min-w-[620px] text-[12.5px]" aria-label={t('Yetkazuvchilarga qarz: to‘lov muddatlari')}>
                <thead><tr><th className={th}>{t('Kontragent')}</th><th className={th}>{t('Hujjat')}</th><th className={`${th} text-right`}>{t('Qoldiq')}</th><th className={th}>{t('To‘lov muddati')}</th><th className={th} /></tr></thead>
                <tbody>{korinadi.map((q) => {
                  const joriy = qoralama[q.provodka_id] ?? q.muddat ?? '';
                  return (
                    <tr key={q.provodka_id} className="border-t border-border" data-testid="muddat-qator">
                      <td className={td}>{q.kontragent ?? t('Kontragent ko‘rsatilmagan')}</td>
                      <td className={td}>{ddmmyyyy(q.sana)} · {MANBA_NOM[q.manba_tur] ? t(MANBA_NOM[q.manba_tur]) : t('Boshqa hujjat')}</td>
                      <td className={`${td} text-right`}><Money value={q.summa} /></td>
                      <td className={td}><input type="date" className={`${kirit} w-40`} aria-label={t('To‘lov muddati')} value={joriy} onChange={(e) => { const v = e.target.value; setQoralama((x) => ({ ...x, [q.provodka_id]: v })); }} /></td>
                      <td className={td}>{joriy !== (q.muddat ?? '') && <button type="button" className="fz-btn fz-btn--sm" disabled={band === q.provodka_id} onClick={() => void saqla(q, joriy)}>{t('Saqlash')}</button>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </details>
  );
}

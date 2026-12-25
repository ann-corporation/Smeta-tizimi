import { useCallback, useEffect, useState } from 'react';
import { t } from '../../i18n/til';
import { buxAktSverkaOzOl, buxFakturalanmaganOl, type AktSverkaOz, type Fakturalanmagan } from '../../api/t2-bux-yangi';
import { HujjatHavola } from './HujjatHavola';
import { TekshirHolat } from './TekshirHolat';
import { Son } from './umumiy';
import { ddmmyyyy, kirit, td, th, type Davr } from './yordamchi';

/** «Fakturalanmagan ishlar»: tasdiqlangan F-2, F-3 chiqarilmagan. Server o'qishi yo'q bo'lsa — bo'lim ko'rinmaydi. */
export function FakturalanmaganIshlar({ kid, versiya }: { kid: number; versiya: number }) {
  const [d, setD] = useState<Fakturalanmagan | null>(null);
  useEffect(() => {
    let tirik = true;
    void buxFakturalanmaganOl(kid).then((r) => { if (tirik) setD(r); });
    return () => { tirik = false; };
  }, [kid, versiya]);
  if (!d) return null;
  const ochiq = d.qatorlar.filter((q) => q.fakturalanmagan_soni > 0);
  return (
    <section className="fz-panel space-y-1" aria-label={t('Fakturalanmagan ishlar')} data-testid="fakturalanmagan">
      <b className="text-[13px]">{t('Fakturalanmagan ishlar')}</b>
      {ochiq.length === 0 ? <p className="text-[12.5px] text-text-mute">{t('F-3 siz tasdiqlangan F-2 topilmadi.')}</p> : (
        <ul className="m-0 list-none divide-y divide-border p-0">
          {ochiq.map((q) => (
            <li key={`${q.shartnoma_id}-${q.obyekt_id}`} className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 py-1 text-[12.5px]">
              <span className="min-w-0 flex-1 break-words">{q.obyekt ?? `#${q.obyekt_id}`}{q.shartnoma ? ` · № ${q.shartnoma}` : ''} · {t('{n} ta F-2', { n: q.fakturalanmagan_soni })}</span>
              <span title={t('ustamali, QQS siz')}><Son v={q.fakturalanmagan?.ustamali ?? null} /></span>
              <a className="fz-btn" href={`/admin/nakopitelniy?obyekt=${q.obyekt_id}`}>{t('F-3 chiqarish')}</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** O'z daftarimizdan akt sverka (bitta kontragent). Birinchi o'qish muvaffaqiyatsiz bo'lsa — server hali bermaydi: ko'rinmaydi. */
export function AktSverkaOzDaftar({ kid, davr, versiya, kontragentlar }: { kid: number; davr: Davr; versiya: number; kontragentlar: ReadonlyArray<{ id: number; nom: string }> }) {
  const [tanlov, setTanlov] = useState<number | null>(null);
  const id = tanlov ?? kontragentlar[0]?.id ?? null;
  const [d, setD] = useState<AktSverkaOz | null>(null);
  const [bor, setBor] = useState(false);
  const [xato, setXato] = useState(false);
  const yukla = useCallback(async () => {
    if (id == null) return;
    setD(null); setXato(false);
    const r = await buxAktSverkaOzOl(kid, id, davr.dan, davr.gacha);
    setD(r);
    if (r) setBor(true); else setXato(true);
  }, [kid, id, davr.dan, davr.gacha]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);
  if (!bor) return null;
  const hisoblandi = d?.holat === 'hisoblandi';
  return (
    <section className="fz-panel space-y-2" aria-label={t('Akt sverka (o‘z daftarimizdan)')} data-testid="akt-sverka-oz">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[13px]">{t('Akt sverka (o‘z daftarimizdan)')}</b>
        <select aria-label={t('Kontragent')} className={`${kirit} max-w-full sm:w-64`} value={id ?? ''} onChange={(e) => setTanlov(Number(e.target.value))}>
          {kontragentlar.map((k) => <option key={k.id} value={k.id}>{k.nom}</option>)}
        </select>
      </div>
      {xato && <p role="alert" className="flex flex-wrap items-center gap-2 text-[12.5px] text-danger">{t('Akt sverkani o‘qib bo‘lmadi.')}<button type="button" className="fz-btn" onClick={() => void yukla()}>{t('Qayta urinish')}</button></p>}
      {d && !hisoblandi && <TekshirHolat holat="nomalum" sabab={t('Bu kontragent bo‘yicha daftarda yozuv yo‘q.')} />}
      {d && hisoblandi && (
        <>
          <div className="grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
            {([[t('Davr boshida'), d.ochilish], [t('Debet'), d.aylanma_dt], [t('Kredit'), d.aylanma_kt], [t('Davr oxirida'), d.yopilish]] as const).map(([nom, v]) => (
              <div key={nom}><span className="block text-[11px] uppercase text-text-mute">{nom}</span><Son v={v} qalin /></div>
            ))}
          </div>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full min-w-[420px] text-[12.5px]">
              <thead><tr><th className={th}>{t('Sana')}</th><th className={th}>{t('Hujjat')}</th><th className={th}>{t('Debet')}</th><th className={th}>{t('Kredit')}</th></tr></thead>
              <tbody>{d.hujjatlar.map((h, i) => (
                <tr key={i} className="border-t border-border"><td className={td}>{ddmmyyyy(h.sana)}</td><td className={td}><HujjatHavola p={{ manba_tur: h.manba_tur ?? '', manba_id: h.manba_id, hujjat: h.hujjat, izoh: null }} /></td><td className={td}><Son v={h.dt} /></td><td className={td}><Son v={h.kt} /></td></tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

/** «Kim qancha to'lashi kerak»: xaridor qabul qilgan buyurtmalar, kelishilgan to'lov sharti va xaridor bilan solishtirma. Buxgalteriya moduli shart emas. */
import { useEffect, useMemo, useState } from 'react';
import { qabulQarziOl, type QabulQarzi } from '../../api/t2-yetkazuvchi';
import type { XaridorQarzi } from '../../lib/yetkazuvchi/qarz';
import { qabulJuft, solishtirmalar, type Solishtirma } from '../../lib/yetkazuvchi/solishtirma';
import { DataTable, DateText, Money, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { SolishtirmaAkti } from './SolishtirmaAkti';

const valyutaNomi = (v: string) => (v === 'UZS' ? t('so‘m') : v);

export function QabulQarzlari({ kompaniyaId, kompaniyaNom, tolovlar }: { kompaniyaId: number; kompaniyaNom: string; /** null — to'lov holati o'qilmagan */ tolovlar: readonly XaridorQarzi[] | null }) {
  const [holat, setHolat] = useState<{ qatorlar: QabulQarzi[]; toliq: boolean } | { sabab: string } | null>(null);
  const [ochiq, setOchiq] = useState<string | null>(null);
  const [akt, setAkt] = useState<Solishtirma | null>(null);
  useEffect(() => {
    let bekor = false;
    setHolat(null); setOchiq(null); setAkt(null);
    void qabulQarziOl(kompaniyaId).then((r) => { if (!bekor) setHolat(r.ok ? { qatorlar: r.qatorlar, toliq: r.toliq !== false } : { sabab: r.error }); });
    return () => { bekor = true; };
  }, [kompaniyaId]);
  const royxat = holat && 'qatorlar' in holat ? holat : null;
  const guruhlar = useMemo(() => (royxat ? solishtirmalar(royxat.qatorlar, royxat.toliq, tolovlar) : []), [royxat, tolovlar]);
  if (holat && 'sabab' in holat) return <p className="fz-note">{t('Qabul qilingan summalar')}: {t(holat.sabab)}</p>;

  const pul = (v: number | null, valyuta: string) => (v == null ? <span className="text-text-mute">{t('noma’lum')}</span> : <><Money value={v} /> {valyutaNomi(valyuta)}</>);
  const ustun: Column<QabulQarzi>[] = [
    { key: 'xaridor', header: t('Xaridor'), primary: true, value: (x) => x.xaridor_nom, truncate: true },
    { key: 'buyurtma', header: t('Buyurtma'), value: (x) => `#${x.buyurtma_id}` },
    { key: 'sana', header: t('Buyurtma sanasi'), render: (x) => <DateText value={x.yaratildi} /> },
    { key: 'summa', header: t('To‘lashi kerak (QQS bilan)'), type: 'money', render: (x) => {
      const s = qabulJuft(x);
      return s.qqsBilan == null && s.qqsSiz != null ? <>{pul(s.qqsSiz, x.valyuta)} <span className="text-text-mute">({t('QQSsiz, QQS stavkasi noma’lum')})</span></> : pul(s.qqsBilan, x.valyuta);
    } },
    { key: 'shart', header: t('Qachon (to‘lov sharti)'), value: (x) => x.tolov_sharti ?? t('to‘lov sharti yozilmagan') },
  ];
  return (
    <>
      <p className="m-0 text-[12px] text-text-mute">{t('Xaridor qabul qilgan miqdor bo‘yicha; to‘langan qismi quyidagi jadvalda (xaridor ochgan bo‘lsa).')}</p>
      {royxat && !royxat.toliq && <p className="fz-note m-0" role="status">{t('Oxirgi 100 ta qabul qilingan buyurtma ko‘rsatilgan.')}</p>}
      <DataTable<QabulQarzi> label={t('Qabul qilingan summalar')} columns={ustun} rows={royxat?.qatorlar ?? []} rowKey={(x) => x.buyurtma_id} loading={!holat}
        empty={{ title: t('Qabul qilingan buyurtma hali yo‘q — qarz xaridor qabul qilgach paydo bo‘ladi.') }} />
      {guruhlar.length > 0 && (
        <section className="fz-panel" aria-label={t('Xaridor bilan solishtirma')}>
          <div className="fz-panel__h"><span>{t('Xaridor bilan solishtirma')}</span></div>
          <ul className="divide-y divide-border text-[12.5px]">
            {guruhlar.map((g) => (
              <li key={g.kalit} className="space-y-1 py-2" data-testid={`solishtirma-${g.kalit}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0"><b>{g.nom}</b> · {t('Buyurtmalar: {n}', { n: g.qatorlar.length })}</span>
                  <span className="inline-flex flex-wrap gap-2">
                    <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" aria-expanded={ochiq === g.kalit} onClick={() => setOchiq(ochiq === g.kalit ? null : g.kalit)}>{ochiq === g.kalit ? t('Yashirish') : t('Buyurtmalar bo‘yicha')}</button>
                    <button type="button" className="fz-btn fz-btn--sm" onClick={() => setAkt(g)}>{t('Solishtirma shakli')}</button>
                  </span>
                </div>
                <p className="m-0">{t('Qabul (QQS bilan)')}: {pul(g.jami, g.valyuta)} · {t('To‘langan')}: {pul(g.tolangan, g.valyuta)} · <b>{t('Qoldiq')}: {pul(g.qoldiq, g.valyuta)}</b></p>
                {g.jami == null && g.jamiQqssiz != null && <p className="m-0">{t('QQSsiz jami')}: {pul(g.jamiQqssiz, g.valyuta)} ({t('QQSsiz, QQS stavkasi noma’lum')})</p>}
                {g.sabab && <p className="m-0 text-text-mute">{t(g.sabab)}</p>}
                {g.xaridorQarzi != null && <p className="m-0 text-warn">{t('Xaridor hisobida qarz boshqacha')}: {pul(g.xaridorQarzi, g.valyuta)}. {t('Boshlang‘ich qoldiq yoki shartnomadagi boshqa yetkazish bo‘lishi mumkin — xaridor bilan aniqlang.')}</p>}
                {ochiq === g.kalit && (
                  <div className="overflow-x-auto"><table className="w-full text-left">
                    <thead><tr><th>{t('Buyurtma')}</th><th>{t('Sana')}</th><th className="text-right">{t('Qabul (QQS bilan)')}</th><th className="text-right">{t('Yetkazib berish (alohida)')}</th></tr></thead>
                    <tbody>{g.qatorlar.map((q) => (
                      <tr key={q.buyurtmaId}><td>#{q.buyurtmaId}{q.holat === 'qisman' ? ` · ${t('Qisman qabul qilindi')}` : ''}</td><td><DateText value={q.sana} /></td><td className="text-right tabular-nums">{pul(q.summa, g.valyuta)}</td><td className="text-right tabular-nums">{q.yetkazish == null ? '—' : pul(q.yetkazish, g.valyuta)}</td></tr>))}</tbody>
                  </table></div>)}
              </li>))}
          </ul>
        </section>
      )}
      {akt && <SolishtirmaAkti kompaniyaId={kompaniyaId} kompaniyaNom={kompaniyaNom} s={akt} yop={() => setAkt(null)} />}
    </>
  );
}

/** Yetkazuvchining prays-listi: ro'yxat, Excel'dan qo'yish (saqlashdan oldin tekshiruv), Bozorga e'lon. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { praysOl, praysSaqla, type PraysQator } from '../../api/t2-yetkazuvchi';
import { bzElonSaqla } from '../../api/t2-bozor';
import { praysAjrat } from '../../lib/yetkazuvchi/prays';
import { toast } from '../../umumiy/ui/Toast';
import { DataTable, Money, Quantity, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';

export function PraysList({ kompaniyaId }: { kompaniyaId: number }) {
  const [qatorlar, setQatorlar] = useState<PraysQator[] | null>(null);
  const [sabab, setSabab] = useState<string | null>(null);
  const [matn, setMatn] = useState('');
  const [band, setBand] = useState(false);

  const yukla = useCallback(async () => {
    const r = await praysOl(kompaniyaId);
    if (r.ok) { setQatorlar(r.qatorlar); setSabab(null); } else { setQatorlar([]); setSabab(r.error); }
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);

  const satrlar = useMemo(() => praysAjrat(matn), [matn]);
  const xatolar = satrlar.filter((s) => s.xato);

  const saqla = async () => {
    setBand(true);
    const r = await praysSaqla(kompaniyaId, satrlar.map((s) => s.qator!));
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    toast(t('Saqlandi: {n} ta mahsulot', { n: r.soni }), 'ok'); setMatn(''); void yukla();
  };
  const ochir = async (q: PraysQator) => {
    const r = await praysSaqla(kompaniyaId, [{ nom: q.nom, birlik: q.birlik, narx: q.narx, qqs_foiz: q.qqs_foiz, zaxira: q.zaxira, yetkazish: q.yetkazish, ochir: true }]);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    void yukla();
  };
  /* Pudratchilar ko'radigan yagona mavjud yo'l — Bozor e'loni. */
  const elon = async (q: PraysQator) => {
    const r = await bzElonSaqla({ tur: 'tovar', holat: 'faol', sarlavha: q.nom, birlik: q.birlik, narx_qqs_siz: q.narx, qqs_bor: (q.qqs_foiz ?? 0) > 0, ...(q.yetkazish ? { tavsif: q.yetkazish } : {}) });
    toast(r.ok ? t('Bozorga e’lon berildi: xaridorlar ko‘radi.') : t('E’lon berilmadi: {kod}', { kod: r.code }), r.ok ? 'ok' : 'danger');
  };

  const ustun: Column<PraysQator>[] = [
    { key: 'nom', header: t('Mahsulot'), primary: true, value: (q) => q.nom, truncate: true },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birlik },
    { key: 'narx', header: t('Narx (QQS siz)'), type: 'money', render: (q) => <Money value={q.narx} /> },
    { key: 'qqs', header: t('QQS %'), type: 'number', value: (q) => q.qqs_foiz },
    { key: 'zaxira', header: t('Zaxira'), type: 'number', render: (q) => <Quantity value={q.zaxira} /> },
    { key: 'yetkazish', header: t('Yetkazish sharti'), value: (q) => q.yetkazish, truncate: true },
    { key: 'amal', header: '', type: 'actions', render: (q) => (
      <span className="inline-flex flex-wrap gap-1">
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void elon(q)}>{t('Bozorga e’lon berish')}</button>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={() => void ochir(q)}>{t('Ro‘yxatdan olish')}</button>
      </span>) },
  ];

  return (
    <section className="space-y-3" aria-label={t('Prays-list')}>
      {sabab && <p className="fz-note" role="alert">{t(sabab)}</p>}
      <div className="fz-panel">
        <div className="fz-panel__h"><span>{t('Excel’dan qo‘yish')}</span></div>
        <p className="m-0 mb-1 text-[12px] text-text-mute">{t('Ustunlar tartibi: nomi, birlik, narx (QQS siz), QQS %, zaxira, yetkazish sharti. Bo‘sh katak noma’lum deb saqlanadi.')}</p>
        <textarea className="h-24 w-full" aria-label={t('Excel’dan qo‘yish')} value={matn} onChange={(e) => setMatn(e.target.value)} />
        {xatolar.length > 0 && <ul className="m-0 text-[12px] text-danger" role="alert">{xatolar.slice(0, 10).map((s) => <li key={s.satr}>{t('{n}-qator', { n: s.satr })}: {t(s.xato!)}</li>)}</ul>}
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm mt-2" disabled={band || !!sabab || !satrlar.length || satrlar.length > 500 || xatolar.length > 0} onClick={() => void saqla()}>
          {t('Saqlash ({n} ta)', { n: satrlar.length })}
        </button>
      </div>
      <DataTable<PraysQator> label={t('Prays-list')} columns={ustun} rows={qatorlar ?? []} rowKey={(q) => q.id} loading={!qatorlar}
        empty={{ title: t('Prays-list bo‘sh. Excel’dagi jadvalni yuqoriga qo‘ying.') }} />
    </section>
  );
}

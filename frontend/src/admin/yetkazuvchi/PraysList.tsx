/** Yetkazuvchining prays-listi: ro'yxat, Excel'dan qo'yish (saqlashdan oldin tekshiruv), Bozorga e'lon (tasdiq bilan; bor e'lon yangilanadi, takrorlanmaydi). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { praysOl, praysSaqla, type PraysQator } from '../../api/t2-yetkazuvchi';
import { bzElonHolat, bzElonSaqla, bzKabinet, type MeningElon } from '../../api/t2-bozor';
import { yangiOperationId } from '../../api/supabase';
import { bozorXatosi } from '../../lib/bozor/xato';
import { elonTop, praysAjrat, PRAYS_MAX } from '../../lib/yetkazuvchi/prays';
import { toast } from '../../umumiy/ui/Toast';
import { DataTable, Money, Quantity, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';

/** Bozorga chiqarishdan oldingi tasdiq: nima, qancha, kimga ko'rinadi. QQS noma'lum bo'lsa tanlanmaguncha chiqmaydi («noma'lum» ≠ «QQS yo'q»). */
function ElonTasdiq({ q, elon, band, chiqar, yop }: { q: PraysQator; elon: MeningElon | null; band: boolean; chiqar: (qqsBor: boolean) => void; yop: () => void }) {
  const [qqs, setQqs] = useState<boolean | null>(q.qqs_foiz == null ? null : q.qqs_foiz > 0);
  return (
    <div className="space-y-2 p-2 text-[12.5px]" role="group" aria-label={t('Bozorga chiqarish')} data-testid={`elon-tasdiq-${q.id}`}>
      <p className="m-0"><b>{q.nom}</b> · {t('birligi')}: {q.birlik} · {t('Narx (QQS siz)')}: <Money value={q.narx} /></p>
      {elon && elon.narx_qqs_siz !== q.narx && <p className="m-0 text-text-mute">{t('Bozordagi hozirgi narx')}: <Money value={elon.narx_qqs_siz} /></p>}
      <p className="m-0">{t('E’lon boshqa kompaniyalarga va ro‘yxatdan o‘tmaganlarga ham ko‘rinadi: nomi, birligi, narxi va yetkazish sharti.')}</p>
      {q.qqs_foiz == null && (
        <fieldset className="m-0 flex flex-wrap items-center gap-3 border-0 p-0"><legend className="p-0">{t('Prays-listda QQS yozilmagan. Siz QQS to‘lovchimisiz?')}</legend>
          <label className="inline-flex items-center gap-1"><input type="radio" name={`qqs-${q.id}`} checked={qqs === true} onChange={() => setQqs(true)} /> {t('Ha, narxga QQS qo‘shiladi')}</label>
          <label className="inline-flex items-center gap-1"><input type="radio" name={`qqs-${q.id}`} checked={qqs === false} onChange={() => setQqs(false)} /> {t('Yo‘q, QQSsiz sotaman')}</label>
        </fieldset>)}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm" disabled={band || qqs == null} onClick={() => qqs != null && chiqar(qqs)}>{elon ? t('E’lonni yangilash') : t('Tasdiqlash va chiqarish')}</button>
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" onClick={yop}>{t('Bekor qilish')}</button>
      </div>
    </div>
  );
}

export function PraysList({ kompaniyaId, ozgardi }: { kompaniyaId: number; /** saqlangandan keyin (birinchi qadamlar belgisi uchun) */ ozgardi?: () => void }) {
  const [qatorlar, setQatorlar] = useState<PraysQator[] | null>(null);
  const [sabab, setSabab] = useState<string | null>(null);
  /** null — o'z e'lonlarim o'qilmadi: takror chiqib ketmasligi uchun yangi e'lon berilmaydi. */
  const [elonlar, setElonlar] = useState<MeningElon[] | null>(null);
  const [profilKerak, setProfilKerak] = useState(false);
  const [matn, setMatn] = useState('');
  const [op, setOp] = useState(yangiOperationId);
  const [band, setBandHolat] = useState(false);
  /* Darhol qulf: tez ikki marta bosilganda ikkinchi so'rov (Bozorda ikkinchi e'lon) ketmaydi — holat qayta chizilguncha kutilmaydi. */
  const qulf = useRef(false);
  const setBand = (x: boolean) => { qulf.current = x; setBandHolat(x); };
  const tirik = useRef(true);
  useEffect(() => { tirik.current = true; return () => { tirik.current = false; }; }, []);
  const [tasdiq, setTasdiq] = useState<number | null>(null);

  const elonYukla = useCallback(async () => { const r = await bzKabinet(); if (tirik.current) setElonlar(r.ok && Array.isArray(r.natija.elonlar) ? r.natija.elonlar : null); }, []);
  const yukla = useCallback(async () => {
    const r = await praysOl(kompaniyaId);
    if (!tirik.current) return;
    if (r.ok) { setQatorlar(r.qatorlar); setSabab(null); } else { setQatorlar([]); setSabab(r.error); }
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); void elonYukla(); }, [yukla, elonYukla]);

  const satrlar = useMemo(() => praysAjrat(matn), [matn]);
  const xatolar = satrlar.filter((s) => s.xato);
  const kop = satrlar.length > PRAYS_MAX;

  const saqla = async () => {
    if (qulf.current) return;
    setBand(true);
    /* Operatsiya raqami matn o'zgarguncha bir xil: tarmoq uzilsa qayta bosish ikkinchi yozuv bo'lmaydi. */
    const r = await praysSaqla(kompaniyaId, satrlar.map((s) => s.qator!), op);
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    toast(t('Saqlandi: {n} ta mahsulot', { n: r.soni }), 'ok'); setMatn(''); setOp(yangiOperationId()); void yukla(); ozgardi?.();
  };
  const ochir = async (q: PraysQator) => {
    if (qulf.current) return;
    setBand(true);
    const r = await praysSaqla(kompaniyaId, [{ nom: q.nom, birlik: q.birlik, narx: q.narx, qqs_foiz: q.qqs_foiz, zaxira: q.zaxira, yetkazish: q.yetkazish, ochir: true }]);
    setBand(false);
    if (!r.ok) { toast(t(r.error), 'danger'); return; }
    void yukla(); ozgardi?.();
  };
  const bozorXato = (kod: string) => { setProfilKerak(kod === 'PROFIL_KERAK'); toast(t(bozorXatosi(kod)), 'danger'); };
  /* Pudratchilar ko'radigan yagona mavjud yo'l — Bozor e'loni. O'z e'loni bo'lsa o'shaning o'zi yangilanadi. */
  const chiqar = async (q: PraysQator, qqsBor: boolean) => {
    if (!elonlar || qulf.current) return;
    const bor = elonTop(elonlar, q.nom, q.birlik);
    setBand(true);
    const r = await bzElonSaqla({ ...(bor ? { id: bor.id } : {}), tur: 'tovar', holat: 'faol', sarlavha: q.nom, birlik: q.birlik, narx_qqs_siz: q.narx, qqs_bor: qqsBor, ...(q.yetkazish ? { tavsif: q.yetkazish } : {}) });
    if (r.ok) await elonYukla();
    setBand(false);
    if (!r.ok) { bozorXato(r.code); return; }
    setProfilKerak(false); setTasdiq(null);
    toast(t(bor ? 'Bozordagi e’lon yangilandi.' : 'Bozorga e’lon berildi: xaridorlar ko‘radi.'), 'ok');
  };
  const toxtat = async (e: MeningElon) => {
    if (qulf.current) return;
    setBand(true);
    const r = await bzElonHolat(e.id, 'toxtatilgan');
    if (r.ok) await elonYukla();
    setBand(false);
    if (!r.ok) bozorXato(r.code); else toast(t('E’lon to‘xtatildi: xaridorlarga ko‘rinmaydi.'), 'ok');
  };

  const bozor = (q: PraysQator) => {
    if (q.narx == null || q.narx <= 0) return <span className="text-[12px] text-text-mute">{t('Bozorga chiqarish uchun narx kerak')}</span>;
    if (!elonlar) return <span className="text-[12px] text-text-mute">{t('Bozordagi e’lonlaringiz o‘qilmadi')}</span>;
    const e = elonTop(elonlar, q.nom, q.birlik);
    if (e?.holat === 'yashirin') return <span className="text-[12px] text-text-mute">{t('Bu e‘lon moderator tomonidan yashirilgan.')}</span>;
    return (<>
      {e?.holat === 'faol' && <StatusBadge tone="done">{t('Bozorda')}</StatusBadge>}
      <button type="button" className="fz-btn fz-btn--sm" disabled={band} aria-expanded={tasdiq === q.id} onClick={() => setTasdiq(tasdiq === q.id ? null : q.id)}>{e?.holat === 'faol' ? t('E’lonni yangilash…') : t('Bozorga e’lon berish')}</button>
      {e?.holat === 'faol' && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void toxtat(e)}>{t('E’lonni to‘xtatish')}</button>}
    </>);
  };

  const ustun: Column<PraysQator>[] = [
    { key: 'nom', header: t('Mahsulot'), primary: true, value: (q) => q.nom, truncate: true },
    { key: 'birlik', header: t('Birlik'), value: (q) => q.birlik },
    { key: 'narx', header: t('Narx (QQS siz)'), type: 'money', render: (q) => <Money value={q.narx} /> },
    { key: 'qqs', header: t('QQS %'), type: 'number', value: (q) => q.qqs_foiz },
    { key: 'zaxira', header: t('Ombordagi zaxira'), type: 'number', render: (q) => <Quantity value={q.zaxira} /> },
    { key: 'yetkazish', header: t('Yetkazish sharti'), value: (q) => q.yetkazish, truncate: true },
    { key: 'amal', header: '', type: 'actions', render: (q) => (
      <span className="inline-flex flex-wrap items-center gap-1">
        {bozor(q)}
        <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void ochir(q)}>{t('Ro‘yxatdan olish')}</button>
      </span>) },
  ];

  return (
    <section className="space-y-3" aria-label={t('Prays-list')}>
      {sabab && <p className="fz-note" role="alert">{t(sabab)}</p>}
      {profilKerak && <p className="fz-note" role="alert">{t('Bozorda sotish uchun avval sotuvchi profilini saqlang.')} <Link to="/admin/bozor-kabinet" className="text-accent underline">{t('Bozor kabinetini ochish')}</Link></p>}
      <div className="fz-panel">
        <div className="fz-panel__h"><span>{t('Excel’dan qo‘yish')}</span></div>
        <p className="m-0 mb-1 text-[12px] text-text-mute">{t('Ustunlar tartibi: nomi, birlik, narx (QQS siz), QQS %, zaxira, yetkazish sharti. Bo‘sh katak noma’lum deb saqlanadi.')} {t('Qo‘yilmagan ustun bor mahsulotda o‘zgarmaydi.')}</p>
        <textarea className="h-24 w-full" aria-label={t('Excel’dan qo‘yish')} value={matn} onChange={(e) => { setMatn(e.target.value); setOp(yangiOperationId()); }} />
        {kop && <p className="m-0 text-[12px] text-danger" role="alert">{t('Bir safarda {max} qatorgacha saqlanadi, siz {n} qator qo‘ydingiz — bo‘lib-bo‘lib qo‘ying.', { max: PRAYS_MAX, n: satrlar.length })}</p>}
        {xatolar.length > 0 && <ul className="m-0 text-[12px] text-danger" role="alert">
          {xatolar.slice(0, 10).map((s) => <li key={s.satr}>{t('{n}-qator', { n: s.satr })}: {t(s.xato!, { n: s.n ?? '' })}</li>)}
          {xatolar.length > 10 && <li>{t('… yana {n} ta xato', { n: xatolar.length - 10 })}</li>}
        </ul>}
        <button type="button" className="fz-btn fz-btn--primary fz-btn--sm mt-2" disabled={band || !!sabab || !satrlar.length || kop || xatolar.length > 0} onClick={() => void saqla()}>
          {t('Saqlash ({n} ta)', { n: satrlar.length })}
        </button>
      </div>
      <DataTable<PraysQator> label={t('Prays-list')} columns={ustun} rows={qatorlar ?? []} rowKey={(q) => q.id} loading={!qatorlar}
        expanded={(q) => (tasdiq === q.id && elonlar ? <ElonTasdiq q={q} elon={elonTop(elonlar, q.nom, q.birlik)} band={band} chiqar={(x) => void chiqar(q, x)} yop={() => setTasdiq(null)} /> : null)}
        empty={{ title: t('Prays-list bo‘sh. Excel’dagi jadvalni yuqoriga qo‘ying.') }} />
    </section>
  );
}

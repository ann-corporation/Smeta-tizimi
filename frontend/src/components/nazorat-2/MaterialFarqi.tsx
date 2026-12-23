/** «Material: smeta va haqiqat» — avval xulosa, keyin F-2 da arzon yopilgan qatorlar va to'rt farq ro'yxati (docs/NAZORAT_2.md §2). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { hajmMatni } from '../../lib/format-yagona';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { useArzonYopilgan, useMaterialFarq } from '../../api/t2-nazorat-2';
import { materialHisobla, type ArzonHolat, type FarqBolim, type MaterialNatija } from '../../lib/nazorat-2/material';
import { foiz, sana as sanaMatni } from '../taminot-nazorat/matn';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Sahna, Xulosa } from './Umumiy';

const OLDIN = 5;
const miqdor = (v: number, birlik: string | null) => `${hajmMatni(v)} ${birlik ?? ''}`.trim();

function Arzon({ a, obyektNomi }: { a: ArzonHolat; obyektNomi: (id: number | null) => string }) {
  return (
    <section className="fz-panel mb-3" data-testid="arzon-yopilgan">
      <div><h3 className="text-[15px] font-semibold">{t('F-2 da arzon yopilgan material')}</h3>
        <p className="text-[12px] text-text-mute">{t('Aktda smeta narxi, haqiqiy kirim narxi esa undan qimmat')}</p></div>
      {a.tur === 'kutilmoqda' && <p role="status" className="text-[13px] text-text-mute">{t('Tekshirilmoqda…')}</p>}
      {a.tur === 'xato' && <p role="alert" className="text-[13px] text-danger">{t('Narxlarni o‘qib bo‘lmadi yoki ko‘rishga ruxsat yo‘q.')}</p>}
      {a.tur === 'narx_yoq' && <p className="text-[13px] text-warn">{t('Noma’lum: birorta kirimga narx yozilmagan. Narx kiritilgach shu yerda o‘zi hisoblanadi.')}</p>}
      {a.tur === 'tayyor' && <>
        <p className="text-[20px] font-bold leading-tight" data-testid="arzon-summa">{a.d.zarar == null ? t('noma’lum') : <FmtN val={a.d.zarar} />}</p>
        <p className="text-[12px] text-text-mute">{t('{a} ta qator arzon yopilgan. Tekshirildi: {n}, haqiqiy narxi noma’lum: {m}.', { a: a.d.arzon.length, n: a.d.tekshirildi, m: a.d.nomalum })}</p>
        {a.d.arzon.length > 0 && <ul className="divide-y divide-border border-t border-border">{a.d.arzon.slice(0, OLDIN).map((x) => (
          <li key={x.kalit} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px]">
            <span className="min-w-0"><span className="block break-words">{x.nomi}, {x.birligi}</span>
              <span className="block text-[11.5px] text-text-mute">{obyektNomi(x.obyektId)} · {t('F-2 №')} {x.akt} · {t('aktda')} <FmtN val={x.narx} />, {t('haqiqiy')} <FmtN val={x.real.narx} /> ({foiz(x.foiz, true)})</span></span>
            <span className="shrink-0 text-right text-danger"><FmtN val={x.zarar} /></span></li>))}</ul>}
      </>}
      <div><Link className="fz-btn fz-btn--sm" to="/admin/taminot-nazorat">{a.tur === 'narx_yoq' ? t('Narx kiritish') : t('Hamma qatorlar')}</Link></div>
    </section>
  );
}

function Bolim({ b }: { b: FarqBolim }) {
  const [soni, setSoni] = useState(OLDIN); const r = b.r;
  return (
    <section className="fz-panel" data-testid={`farq-${b.id}`}>
      <div><h3 className="text-[15px] font-semibold">{b.nom}</h3><p className="text-[12px] text-text-mute">{b.savol}</p></div>
      {r.soni === 0 ? <p className="text-[14px] text-ok">{t('Yo‘q')}</p> : <>
        <div><p className="text-[20px] font-bold leading-tight" data-testid={`farq-${b.id}-summa`}>{r.summa == null ? t('noma’lum') : <FmtN val={r.summa} />}</p>
          <p className="text-[12px] text-text-mute">{t('{n} ta material, haqiqiy kirim narxida, QQS siz', { n: r.soni })}</p>
          {r.narxsiz_soni > 0 && <p className="text-[12px] text-warn">{t('{n} tasining narxi noma’lum — summaga kirmadi', { n: r.narxsiz_soni })}</p>}</div>
        <ul className="divide-y divide-border border-t border-border">{r.top.slice(0, soni).map((x, i) => (
          <li key={`${x.obyekt_id}:${x.nomi}:${x.birligi}:${i}`}><Link to={`/admin/m29?obyekt=${x.obyekt_id}`} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px] hover:underline">
            <span className="min-w-0"><span className="block break-words">{x.nomi}</span>
              <span className="block text-[11.5px] text-text-mute">{x.obyekt} · {b.asosNomi} {miqdor(x.asos, x.birligi)}, {b.haqiqiyNomi} {miqdor(x.haqiqiy, x.birligi)}{x.narx != null && x.narx_sana && <> · {t('narx {sana} dagi kirimdan', { sana: sanaMatni(x.narx_sana) })}</>}</span></span>
            <span className="shrink-0 text-right"><FmtN val={x.summa} /><span className="block text-[11px] text-text-mute">{t('farq')} {miqdor(x.farq, x.birligi)}</span></span></Link></li>))}</ul>
        {r.top.length > soni && <div><button type="button" className="fz-btn fz-btn--sm" onClick={() => setSoni(r.top.length)}>{t('Yana {n} ta', { n: r.top.length - soni })}</button></div>}
        {soni > OLDIN && r.soni > r.top.length && <p className="text-[12px] text-text-mute">{t('Eng katta {n} tasi ko‘rsatildi', { n: r.top.length })}</p>}
      </>}
    </section>
  );
}

export function MaterialTanasi({ n, arzon, obyektNomi, sana }: { n: MaterialNatija; arzon: ArzonHolat; obyektNomi: (id: number | null) => string; sana?: string }) {
  return (
    <Sahna testId="material-farq">
      <Xulosa testId="material-xulosa" bosh={n.bosh} ikkinchi={n.ikkinchi} izohlar={n.izohlar} birinchi={n.birinchi} />
      <Arzon a={arzon} obyektNomi={obyektNomi} />
      <div className="grid items-start gap-3 lg:grid-cols-2">{n.bolimlar.map((b) => <Bolim key={b.id} b={b} />)}</div>
      <p className="mt-4 text-[11.5px] text-text-mute">{t('5 foizdan kichik farq ko‘rsatilmaydi. Ro‘yxatlar bir-biriga qo‘shilmaydi: bitta material ikkitasida turishi mumkin.')}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
    </Sahna>
  );
}

export default function MaterialFarqi() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = useMaterialFarq(kid); const arzon = useArzonYopilgan(q.data ? kid : null);
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const nomlar = useMemo(() => new Map(obyektlar.map((o) => [o.id, o.nom])), [obyektlar]);
  const n = useMemo(() => (q.data ? materialHisobla(q.data, arzon) : null), [q.data, arzon]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <MaterialTanasi n={n} arzon={arzon} obyektNomi={(id) => (id == null ? '—' : nomlar.get(id) ?? `#${id}`)} sana={q.data?.generated_at?.slice(0, 10)} />;
}

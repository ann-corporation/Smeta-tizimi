/** «Material: smeta va haqiqat» — avval xulosa, keyin F-2 da arzon yopilgan qatorlar va to'rt farq ro'yxati (docs/NAZORAT_2.md §2). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { hajmMatni } from '../../lib/format-yagona';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { useArzonYopilgan, useMaterialFarq } from '../../api/t2-nazorat-2';
import { materialHisobla, type ArzonHolat, type FarqBolim, type MaterialNatija } from '../../lib/nazorat-2/material';
import { foiz, sana as sanaMatni } from '../taminot-nazorat/matn';
import { arzonSummasi, materialModeli, miqdorJufti } from '../../lib/vizual/modellar';
import { qisqa, qisqaSom } from '../../lib/vizual/matn';
import type { VRang } from '../../lib/vizual/turlar';
import { JuftUstun, Ochilma, shkala, Ustun, type Shkala } from '../vizual/Chizma';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Sahna, Xulosa } from './Umumiy';

const OLDIN = 5;
const miqdor = (v: number, birlik: string | null) => `${hajmMatni(v)} ${birlik ?? ''}`.trim();

/** Bo'lim sarlavhasi: rang, nom, qisqa summa va umumiy shkaladagi ustun. */
function Bosh({ id, nom, v, soni, rang, sh, matn }: { id: string; nom: string; v: number | null; soni?: number; rang: VRang; sh: Shkala; matn?: string }) {
  return (<>
    <div className="flex items-start justify-between gap-3"><h3 className="min-w-0 break-words text-[15px] font-semibold">{nom}</h3>
      {!matn && <b className="shrink-0 text-[16px] tabular-nums" data-testid={`${id}-summa`}>{v == null ? t('noma’lum') : qisqa(v)}</b>}</div>
    <div className="mt-1.5"><Ustun gacha={v} rang={rang} sh={sh} /></div>
    {(matn || soni != null) && <p className="mt-1 text-[12px] text-text-mute">{matn ?? t('{n} ta material', { n: soni as number })}</p>}
  </>);
}

function Arzon({ a, obyektNomi, sh }: { a: ArzonHolat; obyektNomi: (id: number | null) => string; sh: Shkala }) {
  const matn = a.tur === 'kutilmoqda' ? t('Tekshirilmoqda…') : a.tur === 'xato' ? t('Narxlarni o‘qib bo‘lmadi yoki ko‘rishga ruxsat yo‘q.')
    : a.tur === 'narx_yoq' ? t('Noma’lum: birorta kirimga narx yozilmagan. Narx kiritilgach shu yerda o‘zi hisoblanadi.') : undefined;
  return (
    <Ochilma testId="arzon-yopilgan" bosh={<Bosh id="arzon" nom={t('F-2 da arzon yopilgan material')} v={arzonSummasi(a)} rang="yomon" sh={sh} matn={matn} />}>
      <p className="text-[12px] text-text-mute">{t('Aktda smeta narxi, haqiqiy kirim narxi esa undan qimmat')}</p>
      {a.tur === 'tayyor' && <>
        <p className="text-[12.5px]">{a.d.zarar != null && <><b><FmtN val={a.d.zarar} /></b> · </>}{t('{a} ta qator arzon yopilgan. Tekshirildi: {n}, haqiqiy narxi noma’lum: {m}.', { a: a.d.arzon.length, n: a.d.tekshirildi, m: a.d.nomalum })}</p>
        {a.d.arzon.length > 0 && <ul className="divide-y divide-border border-t border-border">{a.d.arzon.slice(0, OLDIN).map((x) => (
          <li key={x.kalit} className="py-2 text-[13px]">
            <span className="flex justify-between gap-3"><span className="min-w-0 break-words">{x.nomi}, {x.birligi}</span><span className="shrink-0 text-danger"><FmtN val={x.zarar} /></span></span>
            <span className="my-1 flex flex-wrap items-center gap-x-1.5"><span className="text-text-mute">{t('aktda')}</span> <FmtN val={x.narx} /><TrendingUp size={16} className="text-danger" aria-hidden="true" /><span className="text-text-mute">{t('haqiqiy')}</span> <b><FmtN val={x.real.narx} /></b> <span className="text-text-mute">({foiz(x.foiz, true)})</span></span>
            <span className="block text-[11.5px] text-text-mute">{obyektNomi(x.obyektId)} · {t('F-2 №')} {x.akt}</span></li>))}</ul>}
      </>}
      <div><Link className="fz-btn fz-btn--sm" to="/admin/taminot-nazorat">{a.tur === 'narx_yoq' ? t('Narx kiritish') : t('Hamma qatorlar')}</Link></div>
    </Ochilma>
  );
}

function Bolim({ b, rang, sh }: { b: FarqBolim; rang: VRang; sh: Shkala }) {
  const [soni, setSoni] = useState(OLDIN); const r = b.r;
  if (r.soni === 0) return <section className="fz-panel" data-testid={`farq-${b.id}`}><div className="flex items-center justify-between gap-3"><h3 className="text-[15px] font-semibold">{b.nom}</h3><span className="shrink-0 text-[13px] text-ok">{t('Yo‘q')}</span></div></section>;
  return (
    <Ochilma testId={`farq-${b.id}`} bosh={<Bosh id={`farq-${b.id}`} nom={b.nom} v={r.summa} soni={r.soni} rang={rang} sh={sh} />}>
      <div><p className="text-[12px] text-text-mute">{b.savol}</p>
        <p className="text-[12.5px]"><b><FmtN val={r.summa} /></b> · {t('{n} ta material, haqiqiy kirim narxida, QQS siz', { n: r.soni })}</p>
        {r.narxsiz_soni > 0 && <p className="text-[12px] text-warn">{t('{n} tasining narxi noma’lum — summaga kirmadi', { n: r.narxsiz_soni })}</p>}</div>
      <ul className="divide-y divide-border border-t border-border">{r.top.slice(0, soni).map((x, i) => (
        <li key={`${x.obyekt_id}:${x.nomi}:${x.birligi}:${i}`}><Link to={`/admin/m29?obyekt=${x.obyekt_id}`} className="flex flex-col gap-1.5 py-2.5 text-[13px] hover:bg-surface-2">
          <span className="flex justify-between gap-3"><span className="min-w-0 break-words font-medium">{x.nomi}</span><span className="shrink-0"><FmtN val={x.summa} /></span></span>
          <JuftUstun m={miqdorJufti(b, x)} yomon={rang === 'yomon'} matn={(v) => (v == null ? '—' : miqdor(v, x.birligi))} />
          <span className="block text-[11.5px] text-text-mute">{x.obyekt} · {t('farq')} {miqdor(x.farq, x.birligi)}{x.narx != null && x.narx_sana && <> · {t('narx {sana} dagi kirimdan', { sana: sanaMatni(x.narx_sana) })}</>}</span></Link></li>))}</ul>
      {r.top.length > soni && <div><button type="button" className="fz-btn fz-btn--sm" onClick={() => setSoni(r.top.length)}>{t('Yana {n} ta', { n: r.top.length - soni })}</button></div>}
      {soni > OLDIN && r.soni > r.top.length && <p className="text-[12px] text-text-mute">{t('Eng katta {n} tasi ko‘rsatildi', { n: r.top.length })}</p>}
    </Ochilma>
  );
}

export function MaterialTanasi({ n, arzon, obyektNomi, sana }: { n: MaterialNatija; arzon: ArzonHolat; obyektNomi: (id: number | null) => string; sana?: string }) {
  const m = materialModeli(n, arzon), sh = shkala(m.qatorlar.map((x) => x.qiymat));
  return (
    <Sahna testId="material-farq">
      <Xulosa testId="material-xulosa" bosh={n.bosh} ikkinchi={n.ikkinchi} izohlar={n.izohlar} birinchi={n.birinchi} />
      <div className="grid gap-2">
        <Arzon a={arzon} obyektNomi={obyektNomi} sh={sh} />
        {n.bolimlar.map((b) => <Bolim key={b.id} b={b} sh={sh} rang={m.qatorlar.find((x) => x.id === b.id)?.rang ?? 'b'} />)}
      </div>
      <p className="mt-4 text-[11.5px] text-text-mute">{t('5 foizdan kichik farq ko‘rsatilmaydi. Ro‘yxatlar bir-biriga qo‘shilmaydi: bitta material ikkitasida turishi mumkin.')}{sana ? ` ${t('Hisoblangan')}: ${sana}` : ''}</p>
    </Sahna>
  );
}

export default function MaterialFarqi() {
  const kid = useKompaniya().joriy?.id ?? null;
  const q = useMaterialFarq(kid); const arzon = useArzonYopilgan(q.data ? kid : null);
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const nomlar = useMemo(() => new Map(obyektlar.map((o) => [o.id, o.nom])), [obyektlar]);
  const n = useMemo(() => (q.data ? materialHisobla(q.data, arzon, qisqaSom) : null), [q.data, arzon]);
  if (!n) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
  return <MaterialTanasi n={n} arzon={arzon} obyektNomi={(id) => (id == null ? '—' : nomlar.get(id) ?? `#${id}`)} sana={q.data?.generated_at?.slice(0, 10)} />;
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { platformaKatalog } from '../../api/t2-taminot-nazorat';
import { useMaterialToliq, xulosaXatosi } from '../../api/t2-taminot-xulosa';
import { t } from '../../i18n/til';
import { taminotchiKaliti } from '../../lib/taminot-nazorat/hisob';
import type { MaterialQator, MaterialToliq } from '../../lib/taminot-nazorat/shakl';
import { oylar, type Davr } from '../../lib/taminot-nazorat/statistika';
import { Skelet } from '../../umumiy/ui/Sahifa';
import { chiziqRangi, NarxChizma } from './NarxChizma';
import { TortNarxJadval } from './TortNarx';
import { DARAJA, foiz, oyNomi, pul, sababMatni, sana, son } from './matn';

/** Bitta material: oyma-oy narx, bir oydagi farqlar, kirimlar ro'yxati. */
export function MaterialKarta({ m, kid, davr, obyekt, obyektNomi, onOrqaga }: { m: MaterialQator; kid: number; davr: Davr; obyekt: number | null; obyektNomi: (id: number | null) => string; onOrqaga: () => void }) {
  // Davlat katalogi (R2) faqat brauzerda bor: topilgan narx serverga beriladi, solishtirish xulosasini server chiqaradi.
  const [davlat, setDavlat] = useState(false);
  const pl = useQuery({ queryKey: ['taminot-nazorat', 'platforma-katalog', m.kalit], enabled: davlat, staleTime: 600_000, queryFn: () => platformaKatalog([{ nomi: m.nomi, birligi: m.birligi }]) });
  const d = useMaterialToliq(kid, m.kalit, davr, obyekt, (pl.data ?? []).map((x) => ({ narx: x.narx, chorak: x.chorak })));
  return <section className="flex flex-col gap-4" aria-label={m.nomi}>
    <button type="button" className="fz-btn min-h-[44px] self-start" onClick={onOrqaga}><ArrowLeft size={16} aria-hidden="true" />{t('Ro‘yxatga qaytish')}</button>
    <div>
      <h3 className="m-0 break-words text-[17px] font-semibold">{m.nomi}, {m.birligi}</h3>
      <p className={`m-0 mt-1 text-[14px] font-medium ${DARAJA[m.xulosa.daraja].cl}`}>{t(DARAJA[m.xulosa.daraja].nom)}</p>
      <ul className="m-0 mt-1 list-none p-0 text-[14px]">{m.xulosa.sabablar.map((s) => <li key={s.kod}>{sababMatni(s)}</li>)}</ul>
    </div>
    <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-5">
      {([['Oxirgi narx', pul(m.oxirgi?.narx)], ['Eng arzon', pul(m.min)], ['O‘rta (mediana)', pul(m.mediana)], ['Eng qimmat', pul(m.max)], ['Smeta narxi', pul(m.smeta)]] as const)
        .map(([k, v]) => <div key={k}><dt className="text-text-dim">{t(k)}</dt><dd className="m-0 text-[15px] font-medium tabular-nums">{v}</dd></div>)}
    </dl>
    {!!d.error && <p role="alert" className="m-0 text-[14px] text-danger">{t(xulosaXatosi(d.error))}</p>}
    {!d.data && !d.error && <Skelet qatorlar={5} />}
    {d.data && <><TortNarxJadval n={d.data.tort} xulosa={d.data.tortXulosa} davlat={davlat} qidirilmoqda={pl.isLoading} katalogXato={pl.isError} topilmadi={pl.data?.length === 0} onDavlat={() => setDavlat(true)} /><Tafsilot m={d.data} obyektNomi={obyektNomi} /></>}
  </section>;
}

function Tafsilot({ m, obyektNomi }: { m: MaterialToliq; obyektNomi: (id: number | null) => string }) {
  const davr = m.oylik.length ? oylar(m.oylik[0].oy, m.oylik[m.oylik.length - 1].oy) : [];
  const om = new Map(m.oylik.map((o) => [o.oy, o]));
  const tarqoqNom = (tur: 'taminotchi' | 'obyekt', x: string) => (tur === 'taminotchi' ? x : obyektNomi(Number(x) || null));
  return <>
    {davr.length > 0
      ? <NarxChizma sarlavha={t('Oyma-oy narx, QQS siz')} davrlar={davr} yorliq={oyNomi} smeta={m.smeta} tasma={davr.map((d) => om.get(d) ?? null)}
        chiziqlar={[{ nom: t('O‘rta (mediana)'), rang: 'var(--accent)', qiymatlar: davr.map((d) => om.get(d)?.mediana ?? null) },
          ...m.taminotchilar.slice(0, 4).map((x, i) => ({ nom: x.nom, rang: chiziqRangi(i), uzuq: true, qiymatlar: davr.map((d) => om.get(d)?.taminotchi[x.kalit] ?? null) })).filter((c) => c.qiymatlar.some((v) => v != null))]} />
      : <p className="m-0 text-[13px] text-text-dim">{t('Bu material kirimlarining narxi yozilmagan.')}</p>}
    {m.tarqoqlik.length > 0 && <div><h4 className="m-0 mb-1 text-[14px] font-semibold">{t('Bir oyda har xil narx')}</h4>
      <ul className="m-0 list-none p-0 text-[13px]">{m.tarqoqlik.slice(0, 8).map((x) => <li key={x.oy + x.tur} className="border-b border-border py-2 last:border-0">
        {oyNomi(x.oy)}: {tarqoqNom(x.tur, x.arzon)} — {pul(x.arzonNarx)}, {tarqoqNom(x.tur, x.qimmat)} — {pul(x.qimmatNarx)} ({foiz(x.foiz, true)})</li>)}</ul></div>}
    <div><h4 className="m-0 mb-1 text-[14px] font-semibold">{t('Kirimlar')} ({m.kirimSoni})</h4>
      <ul className="m-0 list-none p-0 text-[13px]">{m.kirimlar.map((k) => <li key={k.id} className="grid grid-cols-[1fr_auto] gap-x-3 border-b border-border py-2">
        <span className="min-w-0 break-words">{sana(k.sana)} · {k.taminotchi && taminotchiKaliti(k.taminotchi) ? k.taminotchi : t('ta’minotchi yozilmagan')}</span>
        <span className="text-right font-medium tabular-nums">{pul(k.narx)}</span>
        <span className="min-w-0 break-words text-text-dim">{obyektNomi(k.obyektId)} · {son(k.miqdor)} {k.birligi}{k.hujjat ? ` · ${k.hujjat}` : ''}{k.narx != null && k.ishonch === 'taxminiy' ? ` · ${t('taxminiy')}` : ''}</span>
        <span className="text-right text-text-dim">{k.ortiqcha ? `${t('ortiqcha')} ${pul(k.ortiqcha)}` : ''}</span></li>)}</ul>
      {m.kirimSoni > 200 && <p className="m-0 mt-2 text-[12px] text-text-dim">{t('Oxirgi 200 ta kirim ko‘rsatildi.')}</p>}</div>
  </>;
}

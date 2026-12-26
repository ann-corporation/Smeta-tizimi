/** «Bu oy nima kerak» — shu oy oxirigacha material va pul: qolgan ish x grafik, ombor va kutilayotgan to'lov bilan (docs/NAZORAT_2.md §3). */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { hajmMatni } from '../../lib/format-yagona';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { usePulQotgan } from '../../api/t2-pul-va-zarar';
import { qarz, shartnomaQarzi } from '../../lib/raqam-manba';
import { useRaqamPanel } from '../../lib/raqam-manba/useRaqamPanel';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import type { QotganXom } from '../../lib/pul-va-zarar/turlar';
import { useOyKerak } from '../../api/t2-nazorat-2';
import { oyHisobla, oyOxiri, type OyNatija, type OyUlush } from '../../lib/nazorat-2/oy';
import type { OyMaterial } from '../../lib/nazorat-2/turlar';
import { sana as sanaMatni } from '../taminot-nazorat/matn';
import { materialQoplamasi, oyModeli } from '../../lib/vizual/modellar';
import { qisqaSom } from '../../lib/vizual/matn';
import { Izohlar, Ochilma, OyKunlari, QoplamaChizma, UlushTasma } from '../vizual/Chizma';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Sahna, Xulosa } from './Umumiy';

const OLDIN = 5;
const h = (v: number, b: string | null) => `${hajmMatni(v)} ${b ?? ''}`.trim();

export function OyTanasi({ n, u, material, bugun }: { n: OyNatija; u: OyUlush; material: { top: OyMaterial[]; olish_soni: number }; bugun: string }) {
  const [soni, setSoni] = useState(OLDIN); const m = oyModeli(n);
  return (
    <Sahna testId="oy-kerak">
      <Xulosa testId="oy-xulosa" bosh={n.bosh} ikkinchi={n.ikkinchi} izohlar={n.izohlar} birinchi={n.birinchi}>
        <QoplamaChizma m={m} />
        <Izohlar qismlar={m.kerak} nomalumBor={m.nomalumBor} />
        <OyKunlari bugun={bugun} oxir={oyOxiri(bugun)} />
      </Xulosa>
      <div className="grid gap-2">
        <Ochilma testId="oy-material" ochiq={material.top.length > 0} bosh={<div className="flex items-center justify-between gap-3"><h3 className="text-[15px] font-semibold">{t('Qaysi material olinadi')}</h3>{material.olish_soni > 0 && <span className="shrink-0 text-[13px] text-text-mute">{t('{n} ta material', { n: material.olish_soni })}</span>}</div>}>
          {material.top.length === 0 ? <p className="text-[14px] text-text-dim">{Object.keys(u.ulush).length ? t('Yangi material olish shart emas.') : t('Grafik yo‘q — hisoblanmadi.')}</p> : <>
            <Izohlar raqam={false} qismlar={materialQoplamasi(material.top[0]).qismlar} />
            <ul className="divide-y divide-border border-t border-border">{material.top.slice(0, soni).map((x, i) => <li key={`${x.nomi}:${x.birligi}:${i}`} className="flex flex-col gap-1.5 py-2.5 text-[13px]">
              <span className="flex justify-between gap-3"><span className="min-w-0 break-words font-medium">{x.nomi}</span><span className="shrink-0 text-right">{t('olish kerak')}: <b>{h(x.olish, x.birligi)}</b></span></span>
              <UlushTasma m={materialQoplamasi(x)} balandlik={12} yashirin />
              <span className="flex justify-between gap-3 text-[11.5px] text-text-mute"><span>{t('kerak {a}, omborda {b}', { a: h(x.kerak, x.birligi), b: h(x.qoldiq, x.birligi) })}{x.yolda > 0 && `, ${t('yo‘lda {a}', { a: h(x.yolda, x.birligi) })}`}{x.narx_manba === 'smeta' && ` · ${t('smeta narxida')}`}</span><span className="shrink-0">{x.summa == null ? t('narxi noma’lum') : <FmtN val={x.summa} />}</span></span>
              {x.kech && <span className="block text-[11.5px] text-warn">{t('muddati o‘tgan ish uchun ham kerak')}</span>}</li>)}</ul></>}
          {material.top.length > soni && <div><button type="button" className="fz-btn fz-btn--sm" onClick={() => setSoni(material.top.length)}>{t('Yana {n} ta', { n: material.top.length - soni })}</button></div>}
          {soni > OLDIN && material.olish_soni > material.top.length && <p className="text-[12px] text-text-mute">{t('Eng katta {n} tasi ko‘rsatildi', { n: material.top.length })}</p>}
        </Ochilma>
        <Ochilma testId="oy-pul" bosh={<h3 className="text-[15px] font-semibold">{t('Aniq raqamlar')}</h3>}>
          <ul className="divide-y divide-border border-t border-border">{n.bolaklar.map((b) => <li key={b.id} className="flex min-h-[44px] items-center justify-between gap-3 py-1.5 text-[13px]" data-testid={`oy-pul-${b.id}`}>
            <span className="min-w-0"><span className="block">{b.nom}</span><span className="block text-[11.5px] text-text-mute">{b.izoh}</span>{b.ogoh && <span className="block text-[11.5px] text-warn">{b.ogoh}</span>}</span>
            <span className="shrink-0 text-right">{b.summa == null ? t('noma’lum') : <FmtN val={b.summa} />}</span></li>)}</ul>
          <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-t border-border pt-2 text-[13px]">
            <dt className="font-semibold">{t('Jami kerak')}</dt><dd className="m-0 text-right font-semibold" data-testid="oy-jami">{n.kerak == null ? t('noma’lum') : <FmtN val={n.kerak} />}</dd>
            <dt>{t('Buyurtmachi qarzi')}</dt><dd className="m-0 text-right">{n.kutilgan == null ? t('noma’lum') : <FmtN val={n.kutilgan} />}</dd>
            {n.yetmaydi != null && n.yetmaydi > 0 && <><dt className="text-danger">{t('Yetmaydi')}</dt><dd className="m-0 text-right text-danger"><FmtN val={n.yetmaydi} /></dd></>}
          </dl>
          <p className="text-[11.5px] text-text-mute">{t('Hisob {dan} dan {gacha} gacha. Hamma summa QQS siz.', { dan: sanaMatni(bugun), gacha: sanaMatni(oyOxiri(bugun)) })} {t('Buyurtmachi qarzi shu oy kelishi kafolat emas. Bankdagi pul, soliq va ustama xarajatlar bu hisobga kirmagan.')}</p>
        </Ochilma>
      </div>
      {u.grafiksizObyekt.length > 0 && <section className="fz-panel mt-3" data-testid="oy-grafiksiz"><h3 className="text-[15px] font-semibold">{t('Grafigi to‘liq bo‘lmagan obyektlar')}</h3>
        <p className="text-[12px] text-text-mute">{t('Boshlanish sanasi yoki ish vaqti yo‘q ishlar hisobga kirmadi')}</p>
        <div className="flex flex-wrap gap-2">{u.grafiksizObyekt.slice(0, 20).map((o) => <Link key={o.id} className="fz-btn fz-btn--sm" to={`/admin/grafik?obyekt=${o.id}`}>{o.nom}</Link>)}</div></section>}
    </Sahna>
  );
}

/** «Buyurtmachi qarzi» qatori Rahbar paneli bilan bitta manbadan; QQS foizi shartnoma qatoridan. Panel o'qilmasa — F-3 bo'yicha qator. */
function yagonaQotgan(q: QotganXom | null, p: RahbarPanel | null): QotganXom | null {
  if (!q || !p) return q;
  if (qarz(p).qiymat == null) return null;
  const shartnomalar = p.shartnomalar.flatMap((s) => {
    const summa = shartnomaQarzi(p, s.id);
    if (summa == null || summa <= 0) return [];
    const eski = q.tolanmagan.shartnomalar.find((x) => x.shartnoma_id === s.id);
    return [{ ...(eski ?? { shartnoma_id: s.id, raqam: null, kontragent: null, dan: null }), nds_foiz: eski?.nds_foiz ?? null, qarz_qqs_bilan: summa }];
  });
  return { ...q, tolanmagan: { ...q.tolanmagan, shartnomalar } };
}

export default function OyKerak() {
  const kid = useKompaniya().joriy?.id ?? null; const bugun = bugunToshkent();
  const { g, u, o } = useOyKerak(kid, bugun); const qotgan = usePulQotgan(kid);
  // Qarz o'qilmasa hisob to'xtamaydi: «noma'lum» deb ko'rsatiladi. O'qilayotganda esa kutiladi (xulosa keyin o'zgarib ketmasin).
  const panel = useRaqamPanel(kid);
  const n = useMemo(() => (o.data && u && !qotgan.isPending && panel.holat !== 'yuklanmoqda' ? oyHisobla(o.data, u, yagonaQotgan(qotgan.data ?? null, panel.p), qisqaSom) : null), [o.data, u, qotgan.isPending, qotgan.data, panel.holat, panel.p]);
  if (!n || !u || !o.data) return <KorinishHolati kompaniyaYoq={kid == null} yuklanmoqda={g.isPending || o.isPending || qotgan.isPending} xato={g.error ?? o.error} qayta={() => { if (g.error) void g.refetch(); else void o.refetch(); }} />;
  return <>
    {panel.p && qarz(panel.p).asos === 'belgisiz' && <QabulBelgisiz />}
    <OyTanasi n={n} u={u} material={o.data.material} bugun={bugun} />
  </>;
}

/**
 * «Narx va tannarx» (docs/REAL_TANNARX.md): besh savol, avval bitta gapli javob, keyin loyiha, shartnoma, obyekt, razdel, material.
 * Faqat o'qish. Hisob lib/real-tannarx da; server natijani bir marta hisoblab saqlaydi.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { hajmMatni } from '../../lib/format-yagona';
import { bugunToshkent } from '../../lib/aosr-sana';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { useArzonYopilgan } from '../../api/t2-nazorat-2';
import { useNarxTarixi, useTannarx, useTannarxObyekt } from '../../api/t2-real-tannarx';
import { useChiqimNarx, useTaminotXulosasi, useYopilganNarx } from '../../api/t2-taminot-xulosa';
import type { IerarxiyaManba } from '../../lib/obyekt-ierarxiya';
import type { ArzonHolat } from '../../lib/nazorat-2/material';
import { davrlarga, engQimmatlagan, oylari, qoldiqYigma, razdellarga, yig, yigma, type Daraja, type DavrQator, type RazdelGuruh } from '../../lib/real-tannarx/davr';
import { narxAsosi, narxTarixi, prognozHisobla, qoldiqSabablari, razdelXaritasi, type NarxAsos } from '../../lib/real-tannarx/narx';
import type { TannarxObyekt, TannarxObyektXom, TannarxXom } from '../../lib/real-tannarx/turlar';
import { qoldiqXulosa, som, turdiXulosa, yopilganXulosa } from '../../lib/real-tannarx/xulosa';
import type { YopishNatija } from '../../lib/taminot-nazorat/shakl';
import type { YopishSatr } from '../../lib/taminot-nazorat/solishtirma';
import { chorakNomi, foiz, oyNomi, sana } from '../taminot-nazorat/matn';
import { KorinishHolati } from '../pul-va-zarar/Holat';
import { Sahna, Xulosa } from '../nazorat-2/Umumiy';
import { shkala, Ustun } from '../vizual/Chizma';
import { SmetaBugun, SmetaHaqiqiy, YutildiYoqotildi } from './Rasm';
import { MashinaBolimi, MashinaEslatma } from './MashinaIshi';
import { DalilServer, TarixTanasi, YetkazuvchiTanasi } from './Narxlar';
import { Blok, Daraxt, Farq, Pul, Qator, Royxat, Tugmalar, useManba } from './Qismlar';

export type Savol = 'turdi' | 'mashina' | 'qolgan' | 'yopilgan' | 'tarix' | 'yetkazuvchi';
const savollar = (): { id: Savol; nom: string }[] => [
  { id: 'turdi', nom: t('Aslida qancha turdi') }, { id: 'mashina', nom: t('Mashina ishi') }, { id: 'qolgan', nom: t('Qolgan ish') }, { id: 'yopilgan', nom: t('Yopilgan qatorlar') }, { id: 'tarix', nom: t('Narx tarixi') }, { id: 'yetkazuvchi', nom: t('Yetkazib beruvchi') },
];
const obyektlilar: readonly Savol[] = ['turdi', 'mashina', 'qolgan', 'yopilgan'];
const tugun = (o: TannarxObyekt) => ({ ...o, id: o.obyekt_id });
const davrNomi = (d: string | null) => (d == null ? t('Sanasi yozilmagan') : d.length === 4 ? d : d.includes('Q') ? chorakNomi(d) : oyNomi(d));
const KAT = (k: string) => ({ 'ЧЕЛ': t('Ish haqi'), 'МАШ': t('Mashina'), 'ОБ': t('Uskuna'), 'МАТ': t('Material'), SUB: t('Subpudrat') } as Record<string, string>)[k] ?? t('Boshqa xarajat');

/* ───── 1. Aslida qancha turdi ───── */
function DavrJadvali({ xs, daraja, onDaraja }: { xs: DavrQator[]; daraja: Daraja; onDaraja: (d: Daraja) => void }) {
  const sh = shkala(xs.map((x) => x.jami));
  return <Blok nom={t('Davr bo‘yicha')} izoh={t('O‘ngda ostida: shu davrda olingan material smeta narxidan qancha farq qildi')} testId="tannarx-davr">
    <Tugmalar<Daraja> yorliq={t('Davr')} joriy={daraja} onTanla={onDaraja} xs={[{ id: 'yil', nom: t('Yil') }, { id: 'chorak', nom: t('Chorak') }, { id: 'oy', nom: t('Oy') }]} />
    <Royxat>{xs.map((x) => <li key={x.davr ?? ''}>
      <Qator nom={davrNomi(x.davr)} izoh={[x.material != null ? `${t('material')} ${som(x.material)}` : null, x.boshqa != null ? `${t('ish haqi va boshqa')} ${som(x.boshqa)}` : null, x.narxsiz > 0 ? t('narxi noma’lum kirim: {n}', { n: x.narxsiz }) : null].filter(Boolean).join(' · ')}
        asosiy={<Pul v={x.jami} />} ost={x.farq == null ? null : <><Farq v={x.farq} />{x.foiz != null && ` (${foiz(x.foiz, true)})`}</>} />
      <div className="mb-2"><Ustun gacha={x.jami} rang="a" sh={sh} balandlik={10} /></div>
    </li>)}</Royxat>
  </Blok>;
}

const Tarif = () => <details className="mt-2 text-[12.5px]"><summary className="min-h-[32px] cursor-pointer text-accent">{t('Haqiqiy tannarx qanday hisoblanadi?')}</summary>
  <p className="m-0 mt-1 max-w-[75ch] text-text-dim">{t('Har kirim o‘zining haqiqiy narxida, kirgan oyida sanaladi. Omborda turgan material ham ichida. Unga obyektga yozilgan ish haqi, mashina va boshqa xarajatlar qo‘shiladi. «Real foyda» ham shunday hisoblaydi. Narxi yozilmagan kirim taxmin qilinmaydi. Hamma summa QQS siz.')}</p></details>;

export function TurdiTanasi({ xom, manba, onTanla }: { xom: TannarxXom; manba: IerarxiyaManba | null; onTanla: (id: number) => void }) {
  const [daraja, setDaraja] = useState<Daraja>('yil');
  const y = yigma(oylari(xom.obyektlar)), gap = turdiXulosa(y, xom.obyektlar, false);
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null}><SmetaHaqiqiy y={y} /></Xulosa>
    <DavrJadvali xs={davrlarga(xom.obyektlar, daraja)} daraja={daraja} onDaraja={setDaraja} />
    <Daraxt testId="tannarx-daraxt" xs={xom.obyektlar.map(tugun)} manba={manba} onTanla={onTanla} raqam={(ys) => { const y = yigma(oylari(ys)); return { asosiy: <Pul v={y.jami} />, ost: y.farq == null ? null : <Farq v={y.farq} />, izoh: y.narxsiz > 0 ? t('narxi noma’lum kirim: {n}', { n: y.narxsiz }) : null }; }} />
    {xom.boshlanmagan_soni > 0 && <p className="text-[12.5px] text-text-mute">{t('{n} ta obyektda hali kirim ham, xarajat ham yo‘q', { n: xom.boshlanmagan_soni })}</p>}
    <Tarif />
  </>;
}

const razdelNomi = (g: Pick<RazdelGuruh, 'tur' | 'nom'>) => (g.tur === 'razdel' ? g.nom! : g.tur === 'kop' ? t('Bir necha razdelda ishlatiladi') : t('Smetada topilmadi'));
export function TurdiObyekt({ o, d }: { o: TannarxObyekt; d: TannarxObyektXom }) {
  const [daraja, setDaraja] = useState<Daraja>('yil'); const [ochiq, setOchiq] = useState<string | null>(null);
  const y = yigma(oylari([o])), gap = turdiXulosa(y, [o], true), qimmat = engQimmatlagan(d.materiallar, 3);
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} izohlar={gap.izohlar} birinchi={null} ikkinchi={[gap.ikkinchi, qimmat.length ? t('Eng ko‘p qimmatlagani: {r}.', { r: qimmat.map((x) => `${x.nomi} (+${som(x.farq!)})`).join(', ') }) : null].filter(Boolean).join(' ') || null}><SmetaHaqiqiy y={y} /></Xulosa>
    <DavrJadvali xs={davrlarga([o], daraja)} daraja={daraja} onDaraja={setDaraja} />
    {razdellarga(d.materiallar).map((g) => <Blok key={`${g.tur}|${g.nom ?? ''}`} testId="tannarx-razdel" nom={razdelNomi(g)} izoh={<><Pul v={g.summa} />{g.farq != null && <> · {t('smetadan farq')} <Farq v={g.farq} /></>}{g.narxsiz > 0 && ` · ${t('narxi noma’lum kirim: {n}', { n: g.narxsiz })}`}</>}>
      <Royxat>{g.materiallar.map((m) => { const k = `${m.nomi}|${m.birligi ?? ''}`; return <li key={k}>
        <Qator onBos={() => setOchiq(ochiq === k ? null : k)} nom={m.nomi} izoh={[m.hajm == null ? null : `${hajmMatni(m.hajm)} ${m.birligi ?? ''}`, m.smetaNarx == null ? null : `${t('smeta narxi')} ${som(m.smetaNarx)}`, m.narxsiz > 0 ? t('narxi noma’lum kirim: {n}', { n: m.narxsiz }) : null].filter(Boolean).join(' · ')} asosiy={<Pul v={m.summa} />} ost={m.farq == null ? null : <Farq v={m.farq} />} />
        {ochiq === k && <ul className="m-0 mb-2 list-none rounded border border-border px-3 py-1 text-[12.5px]">{m.oylar.map((x) => <li key={x.oy ?? ''} className="flex justify-between gap-3 py-1"><span>{davrNomi(x.oy)}{x.hajm != null && ` · ${hajmMatni(x.hajm)} ${m.birligi ?? ''}`}{x.narxsiz_soni > 0 && ` · ${t('narxi noma’lum kirim: {n}', { n: x.narxsiz_soni })}`}</span><Pul v={x.summa} /></li>)}</ul>}
      </li>; })}</Royxat></Blok>)}
    {Object.keys(o.xarajat_kesim).length > 0 && <Blok nom={t('Yozilgan xarajatlar')} testId="tannarx-xarajat"><Royxat>{Object.entries(o.xarajat_kesim).map(([k, v]) => <li key={k}><Qator nom={KAT(k)} asosiy={<Pul v={v} />} /></li>)}</Royxat></Blok>}
    <Blok nom={t('Shundan omborda turgani')} izoh={t('Bu summa yuqoridagi hisob ichida, qo‘shilmaydi')} testId="tannarx-ombor"><Qator nom={t('Hali ishlatilmagan material')} izoh={o.omborda.narxsiz_soni > 0 ? t('narxi noma’lum material: {n}', { n: o.omborda.narxsiz_soni }) : null} asosiy={<Pul v={o.omborda.summa} />} /></Blok>
    <Tarif />
  </>;
}

/* ───── 2. Qolgan ish ───── */
export function QolganTanasi({ xom, manba, onTanla }: { xom: TannarxXom; manba: IerarxiyaManba | null; onTanla: (id: number) => void }) {
  const q = qoldiqYigma(xom.obyektlar), gap = qoldiqXulosa(q);
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null}><SmetaBugun q={q} /></Xulosa>
    <Daraxt testId="tannarx-daraxt" xs={xom.obyektlar.map(tugun)} manba={manba} onTanla={onTanla} raqam={(ys) => { const q = qoldiqYigma(ys); return q.hisoblangan === 0 ? { asosiy: <span className="font-normal text-text-mute">{t('hisoblanmagan')}</span> }
      : { asosiy: <Farq v={q.malumBaza ? q.farq : null} />, izoh: q.malumBaza ? t('smetada {a}, bugun {b}', { a: som(q.malumBaza), b: som(q.malumJoriy ?? 0) }) : null, ost: q.nomalumBaza ? <span className="text-text-mute">{t('narxi noma’lum')}: <FmtN val={q.nomalumBaza} /></span> : null }; }} />
    <p className="text-[12.5px] text-text-mute">{t('Ustamasiz, QQS siz. Qolgan ish: smeta hajmidan tasdiqlangan F-2 ayirilgani.')}</p>
  </>;
}

export function QolganObyekt({ d, asos, bugun }: { d: TannarxObyektXom; asos: NarxAsos | null; bugun: string }) {
  const [tugash, setTugash] = useState('');
  const p = d.qoldiq?.paket ?? null, resurslar = useMemo(() => (asos ? narxTarixi(asos) : []), [asos]);
  const pr = p && tugash ? prognozHisobla(p, resurslar, bugun, tugash) : null;
  if (!p) return <Xulosa testId="tannarx-xulosa" bosh={t('Qolgan ish hali hisoblanmagan.')} ikkinchi={t('Birozdan keyin qayta oching.')} izohlar={[]} birinchi={null} />;
  const yq = qoldiqYigma([{ qoldiq: { sana: d.qoldiq!.sana, eskirgan: d.qoldiq!.eskirgan, baza: p.qoldiq.baza, malum_baza: p.qoldiq.malum.baza, malum_joriy: p.qoldiq.malum.joriy, malum_farq: p.qoldiq.malum.farq, nomalum_baza: p.qoldiq.nomalum.baza } }]), gap = qoldiqXulosa(yq);
  const sabab = qoldiqSabablari(p), nom = [...p.nomalum_resurslar].filter((r) => r.qoldiq_baza !== 0).sort((a, b) => b.qoldiq_baza - a.qoldiq_baza).slice(0, 8);
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null}><SmetaBugun q={yq} /></Xulosa>
    {sabab.length > 0 && <Blok nom={t('Farqni shu resurslar keltiryapti')} testId="qolgan-sabab"><Royxat>{sabab.map((r) => <li key={r.kalit}><Qator nom={r.nom ?? r.kalit} izoh={t('qolgan {h} {b}: smetada {a}, bugun {j}', { h: hajmMatni(r.qoldiq_hajm), b: r.birlik ?? '', a: som(r.baza_narx), j: som(r.joriy_narx) })} asosiy={<Farq v={r.qoldiq_farq} />} ost={foiz(r.farq_foiz, true)} /></li>)}</Royxat></Blok>}
    {nom.length > 0 && <Blok nom={t('Bugungi narxi noma’lum')} izoh={t('Smeta narxidagi qiymati. Farqqa qo‘shilmagan.')} testId="qolgan-nomalum"><Royxat>{nom.map((r) => <li key={r.kalit}><Qator nom={r.nom ?? r.kalit} izoh={`${hajmMatni(r.qoldiq_hajm)} ${r.birlik ?? ''}`} asosiy={<Pul v={r.qoldiq_baza} />} /></li>)}</Royxat></Blok>}
    <section className="mb-4 rounded-lg border-2 border-dashed border-border p-4" data-testid="prognoz">
      <h3 className="text-[15px] font-semibold"><span className="fz-chip mr-2">{t('PROGNOZ')}</span>{t('Narx oxirgi 6 oydagidek o‘zgarsa')}</h3>
      <label className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">{t('Obyekt qaysi oyda tugaydi?')}<input type="month" className="min-h-[44px] rounded border border-border bg-surface px-2" min={bugun.slice(0, 7)} value={tugash} onChange={(e) => setTugash(e.target.value)} /></label>
      {tugash && (pr ? <><p className="m-0 mt-2 text-[14px]" data-testid="prognoz-natija">{(pr.farq ?? 0) < 0 ? t('Taxminan: qolgan ish smetadan {a} arzonga tushadi.', { a: som(-pr.farq!) }) : t('Taxminan: qolgan ish smetadan {a} qimmatga tushadi.', { a: som(pr.farq ?? 0) })} {pr.qoshimcha < 0 ? t('Bugungi narxga nisbatan {b} arzonroq.', { b: som(-pr.qoshimcha) }) : t('Bugungi narxga nisbatan {b} qimmatroq.', { b: som(pr.qoshimcha) })}</p>
        <p className="m-0 mt-1 text-[12.5px] text-text-dim">{t('{n} ta resursda narx yo‘nalishi bor.', { n: pr.trendli })}{pr.trendsiz > 0 && ` ${t('{m} tasida oxirgi 6 oyda 3 oylik narx yo‘q, ular bugungi narxida olindi.', { m: pr.trendsiz })}`}</p></>
        : <p className="m-0 mt-2 text-[13px] text-text-dim" data-testid="prognoz-yoq">{asos ? t('Prognoz qilib bo‘lmaydi: tugash oyi kelajakda bo‘lishi va resurslarda oxirgi 6 oyda kamida 3 oylik narx yozilgan bo‘lishi kerak.') : t('Narx tarixi yuklanmoqda…')}</p>)}
      <p className="m-0 mt-2 text-[12px] text-text-mute">{t('Bu fakt emas. Yuqoridagi haqiqiy raqamlarga qo‘shilmaydi.')}</p>
    </section>
    <p className="text-[12px] text-text-mute">{t('Hisoblangan')}: {sana(d.qoldiq!.sana)}. {t('Ustamasiz, QQS siz. Qolgan ish: smeta hajmidan tasdiqlangan F-2 ayirilgani.')}</p>
  </>;
}

/* ───── 3. Yopilgan qatorlar ───── */
function YopiqRoyxat({ xs, joy, testId }: { xs: readonly YopishSatr[]; joy: (x: YopishSatr) => string | null; testId: string }) {
  const [soni, setSoni] = useState(20);
  return <><Royxat testId={testId}>{xs.slice(0, soni).map((x) => <li key={x.kalit}><Qator nom={x.nomi} izoh={<>{joy(x)}{joy(x) && ' · '}{t('{h} {b}: yopilgan {a}, o‘sha paytda {r}', { h: hajmMatni(x.hajm), b: x.birligi, a: som(x.narx), r: som(x.real.narx) })} ({sana(x.real.sana)}{x.real.taminotchi && `, ${x.real.taminotchi}`})</>}
    asosiy={<span className={x.zarar > 0 ? 'text-danger' : 'text-ok'}>{x.zarar > 0 ? '−' : '+'}<FmtN val={Math.abs(x.zarar)} /></span>} ost={foiz(x.foiz, true)} /></li>)}</Royxat>
    {xs.length > soni && <button type="button" className="fz-btn self-start" onClick={() => setSoni(soni + 40)}>{t('Yana {n} ta', { n: xs.length - soni })}</button>}</>;
}

export function YopilganTanasi({ xom, manba, arzon, onTanla }: { xom: TannarxXom; manba: IerarxiyaManba | null; arzon: ArzonHolat; onTanla: (id: number) => void }) {
  if (arzon.tur !== 'tayyor') return <Xulosa testId="tannarx-xulosa" ikkinchi={null} izohlar={[]} birinchi={null} bosh={arzon.tur === 'kutilmoqda' ? t('Yopilgan qatorlar tekshirilmoqda…') : arzon.tur === 'narx_yoq' ? t('Haqiqiy narx yozilmagan, shuning uchun F-2 arzon yopilganini bilib bo‘lmaydi') : t('Yopilgan qatorlarni o‘qib bo‘lmadi. Birozdan keyin qayta oching.')} />;
  const d = arzon.d, gap = yopilganXulosa(d), nom = new Map(xom.obyektlar.map((o) => [o.obyekt_id, o.nom]));
  const xs = xom.obyektlar.map(tugun).filter((o) => [...d.arzon, ...d.qimmat].some((x) => x.obyektId === o.id));
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null}><YutildiYoqotildi d={d} /></Xulosa>
    {xs.length > 0 && <Daraxt testId="tannarx-daraxt" xs={xs} manba={manba} onTanla={onTanla} raqam={(ys) => { const id = new Set(ys.map((y) => y.id)), f = (q: readonly YopishSatr[]) => yig(q.filter((x) => id.has(x.obyektId ?? 0)).map((x) => Math.abs(x.zarar))); const z = f(d.arzon), y = f(d.qimmat);
      return { asosiy: z == null ? <span className="font-normal text-text-mute">{t('arzon yopilgani yo‘q')}</span> : <span className="text-danger">−<FmtN val={z} /></span>, ost: y == null ? null : <span className="text-ok">+<FmtN val={y} /></span> }; }} />}
    {d.arzon.length > 0 && <Blok nom={t('Arzon yopilgan qatorlar')} izoh={t('Akt narxi o‘sha paytdagi haqiqiy narxdan 5% va undan ko‘p past')}><YopiqRoyxat testId="arzon-qatorlar" xs={d.arzon} joy={(x) => [nom.get(x.obyektId ?? 0), x.akt ? `${t('akt')} №${x.akt}` : null].filter(Boolean).join(' · ')} /></Blok>}
  </>;
}

/** `f2` va `m29` — tayyor server natijasi (`f2` Ta'minot nazorati bilan bitta). `m29` hali kelmagan bo'lsa o'rnida `m29Holat` turadi. */
export function YopilganObyekt({ d, f2, m29, m29Holat = null }: { d: TannarxObyektXom; f2: YopishNatija; m29: YopishNatija | null; m29Holat?: ReactNode }) {
  const razdel = useMemo(() => razdelXaritasi(d), [d]), gap = yopilganXulosa(f2);
  const f2Joy = (x: YopishSatr) => [razdel.get(x.ref), x.akt ? `${t('akt')} №${x.akt}` : null].filter(Boolean).join(' · ');
  return <>
    <Xulosa testId="tannarx-xulosa" bosh={gap.bosh} ikkinchi={gap.ikkinchi} izohlar={gap.izohlar} birinchi={null}><YutildiYoqotildi d={f2} /></Xulosa>
    {f2.arzon.length > 0 && <Blok nom={t('Arzon yopilgan qatorlar')} izoh={t('Akt narxi o‘sha paytdagi haqiqiy narxdan 5% va undan ko‘p past')}><YopiqRoyxat testId="arzon-qatorlar" xs={f2.arzon} joy={f2Joy} /></Blok>}
    {f2.qimmat.length > 0 && <Blok nom={t('Foydasiga yopilgan qatorlar')}><YopiqRoyxat testId="qimmat-qatorlar" xs={f2.qimmat} joy={f2Joy} /></Blok>}
    <Blok nom={t('Ombordan chiqarilgan material (M-29)')} testId="m29" izoh={t('Smeta narxi o‘sha paytdagi haqiqiy narx bilan. F-2 bilan qo‘shilmaydi: bitta material ikkalasida ham bo‘ladi.')}>
      {m29 ? <><p className="m-0 text-[14px]">{m29.tekshirildi === 0 ? t('Solishtirib bo‘lmadi: haqiqiy narx yoki smeta narxi yo‘q.') : <>{t('Smetadan qimmat')}: <b><FmtN val={m29.zarar ?? 0} /></b> · {t('smetadan arzon')}: <b><FmtN val={m29.foyda ?? 0} /></b>{m29.nomalum > 0 && ` · ${t('noma’lum')}: ${m29.nomalum}`}</>}</p>
      <YopiqRoyxat testId="m29-qatorlar" xs={[...m29.arzon, ...m29.qimmat]} joy={(x) => (x.akt ? oyNomi(x.akt) : null)} /></> : m29Holat}</Blok>
  </>;
}

/* ───── Bo'lim ───── */
type Sorov = { isPending: boolean; error: unknown; refetch: () => unknown };
const Holat = ({ q, kompaniyaYoq = false }: { q: Sorov; kompaniyaYoq?: boolean }) => <KorinishHolati kompaniyaYoq={kompaniyaYoq} yuklanmoqda={q.isPending} xato={q.error} qayta={() => void q.refetch()} />;
/** Ta'minot nazorati bilan bitta server natijasi va so'rov kaliti (12 oy, butun kompaniya): raqam ikki sahifada bir xil, ikki marta o'qilmaydi. */
function YetkazuvchiServer({ kid, bugun }: { kid: number; bugun: string }) {
  const q = useTaminotXulosasi(kid, '12', null);
  return q.data ? <YetkazuvchiTanasi n={q.data} bugun={bugun} dalil={(x) => <DalilServer kid={kid} kalit={x.kalit} />} /> : <Holat q={q} />;
}
function YopilganServer({ kid, oid, d }: { kid: number | null; oid: number; d: TannarxObyektXom }) {
  const f2 = useYopilganNarx(kid, oid), m29 = useChiqimNarx(kid, oid);
  return f2.data ? <YopilganObyekt d={d} f2={f2.data} m29={m29.data ?? null} m29Holat={<Holat q={m29} />} /> : <Holat q={f2} />;
}
export default function NarxTannarx() {
  const kid = useKompaniya().joriy?.id ?? null, bugun = bugunToshkent();
  const [qs, setQs] = useSearchParams();
  const xs = savollar(), savol = xs.find((x) => x.id === qs.get('savol'))?.id ?? 'turdi', oq = Number(qs.get('obyekt')), oid = obyektlilar.includes(savol) && Number.isSafeInteger(oq) && oq > 0 ? oq : null;
  const ot = (p: Record<string, string | null>) => setQs((e) => { const n = new URLSearchParams(e); for (const [k, v] of Object.entries(p)) if (v == null) n.delete(k); else n.set(k, v); return n; });
  const narxKerak = savol === 'tarix' || (oid != null && savol === 'qolgan');
  const q = useTannarx(kid), d = useTannarxObyekt(kid, oid), n = useNarxTarixi(kid, narxKerak), manba = useManba(kid);
  const asos = useMemo(() => (n.data ? narxAsosi(n.data) : null), [n.data]);
  const o = q.data?.obyektlar.find((x) => x.obyekt_id === oid) ?? null, tanla = (id: number) => ot({ obyekt: String(id) });
  const holat = (x: Sorov) => <Holat q={x} kompaniyaYoq={kid == null} />;
  const tana = () => {
    if (savol === 'tarix') return asos ? <TarixTanasi a={asos} /> : holat(n);
    if (savol === 'yetkazuvchi') return kid == null ? holat(q) : <YetkazuvchiServer kid={kid} bugun={bugun} />;
    if (savol === 'mashina') return kid == null ? holat(q) : <MashinaBolimi kid={kid} oid={oid} manba={manba} onTanla={tanla} />;
    if (!q.data) return holat(q);
    if (oid == null) return savol === 'turdi' ? <TurdiTanasi xom={q.data} manba={manba} onTanla={tanla} /> : savol === 'qolgan' ? <QolganTanasi xom={q.data} manba={manba} onTanla={tanla} /> : <YopilganKompaniya kid={kid} xom={q.data} manba={manba} onTanla={tanla} />;
    if (!d.data) return holat(d);
    if (savol === 'turdi') return o ? <TurdiObyekt o={o} d={d.data} /> : <p className="text-[13px] text-text-dim">{t('Bu obyektda hali kirim ham, xarajat ham yo‘q')}</p>;
    if (savol === 'qolgan') return <QolganObyekt d={d.data} asos={asos} bugun={bugun} />;
    return <YopilganServer kid={kid} oid={oid} d={d.data} />;
  };
  return <Sahna testId="narx-tannarx">
    <Tugmalar<Savol> yorliq={t('Savollar')} xs={xs} joriy={savol} onTanla={(x) => ot({ savol: x })} />
    {oid != null && <div className="mb-3 flex flex-wrap items-center gap-2"><button type="button" className="fz-btn min-h-[40px]" onClick={() => ot({ obyekt: null })}><ArrowLeft aria-hidden="true" />{t('Hamma obyekt')}</button><h2 className="min-w-0 break-words text-[16px] font-semibold">{o?.nom ?? d.data?.nom ?? ''}</h2></div>}
    {savol === 'turdi' && kid != null && <MashinaEslatma kid={kid} oid={oid} onOch={() => ot({ savol: 'mashina' })} />}
    {tana()}
  </Sahna>;
}
function YopilganKompaniya({ kid, ...p }: { kid: number | null; xom: TannarxXom; manba: IerarxiyaManba | null; onTanla: (id: number) => void }) { return <YopilganTanasi {...p} arzon={useArzonYopilgan(kid)} />; }

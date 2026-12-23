/**
 * /admin/taminot-nazorat — Ta'minot nazorati: butun kompaniya bo'yicha «shu narx rostdanmi yoki aldayaptimi?».
 * Hisob: lib/taminot-nazorat (sof); o'qish: api/t2-taminot-nazorat. Og'ir o'qish izga bog'langan (react-query): iz o'zgarmasa kirimlar qayta o'qilmaydi.
 * Qoidalar va jarayon xaritasi: docs/TAMINOT_NAZORAT.md. Hamma narx QQS siz.
 */
import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { katalogNarxlari, narxJuftlari, narxKuzatuvlari, nazoratIzi, nazoratKirimlari, natijaOl as ol, obyektPaketlari, omborHuquqi, smetaNarxlari } from '../../api/t2-taminot-nazorat';
import { ArzonYopilgan } from '../../components/taminot-nazorat/ArzonYopilgan';
import { MaterialKarta } from '../../components/taminot-nazorat/MaterialKarta';
import { NarxHarakatiKorinish } from '../../components/taminot-nazorat/NarxHarakatiKorinish';
import { NarxsizKirimlar } from '../../components/taminot-nazorat/NarxsizKirimlar';
import { DARAJA, foiz, pul, qoidaQatorlari, sababMatni, taminotchiMatni } from '../../components/taminot-nazorat/matn';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { sahifaHolati } from '../../lib/jarvis/sahifa-kontekst';
import { useSahifaKontekst } from '../../lib/jarvis/useSahifaKontekst';
import { nomKaliti } from '../../lib/ombor-moslash/moslash';
import { nazoratHisobla, type Daraja, type Nazorat } from '../../lib/taminot-nazorat/hisob';
import { juftXaritasi, sinonimXaritasi } from '../../lib/taminot-nazorat/bir-c';
import { narxsizSabablari, type NarxsizSabab } from '../../lib/taminot-nazorat/narxsiz-sabab';
import { bittaNds, narxBiriktir } from '../../lib/taminot-nazorat/kuzatuv';
import { narxHarakatiQur } from '../../lib/taminot-nazorat/narx-harakati';
import { davrBoshi, type Davr } from '../../lib/taminot-nazorat/statistika';
import { KompaniyaKerak } from '../../umumiy/kontekst/KompaniyaKerak';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { Sahifa, Skelet } from '../../umumiy/ui/Sahifa';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

type Bolim = 'material' | 'taminotchi' | 'harakat' | 'yopilgan' | 'narxsiz';
const BOLIM: [Bolim, string][] = [['material', 'Materiallar'], ['taminotchi', 'Ta’minotchilar'], ['harakat', 'Narx harakati'], ['yopilgan', 'Arzon yopilgan ishlar'], ['narxsiz', 'Narxsiz kirimlar']];
const DAVR: [Davr, string][] = [['3', '3 oy'], ['6', '6 oy'], ['12', '12 oy'], ['hammasi', 'Hammasi']];
const YANGI_MS = 60_000;

export default function TaminotNazorat() {
  const { joriy } = useKompaniya();
  return joriy?.id ? <Ichki key={joriy.id} kid={joriy.id} /> : <KompaniyaKerak nima="Ta’minot nazorati" />;
}

function Ichki({ kid }: { kid: number }) {
  const qc = useQueryClient();
  const { obyektlar } = useT2ObyektlarRoyxati(kid);
  const [bolim, setBolim] = useState<Bolim>('material'); const [davr, setDavr] = useState<Davr>('12'); const [obyekt, setObyekt] = useState<number | null>(null);
  const [tanlangan, setTanlangan] = useState<string | null>(null);

  const iz = useQuery({ queryKey: ['taminot-nazorat', 'iz', kid], queryFn: () => ol(nazoratIzi(kid)), staleTime: YANGI_MS });
  const kirim = useQuery({ queryKey: ['taminot-nazorat', 'kirim', kid, iz.data], enabled: !!iz.data, staleTime: Infinity, queryFn: () => ol(nazoratKirimlari(kid)), placeholderData: (x) => x });
  // Narx FAQAT kuzatuv qatlamidan (t2_narx_kuzatuv); narx yozilganda kirimlar qayta o'qilmaydi.
  const kuz = useQuery({ queryKey: ['taminot-nazorat', 'kuzatuv', kid], queryFn: () => ol(narxKuzatuvlari(kid)), staleTime: YANGI_MS, placeholderData: (x) => x });
  const kirimlar = useMemo(() => (kirim.data && kuz.data ? narxBiriktir(kirim.data, kuz.data.qatorlar) : undefined), [kirim.data, kuz.data]);
  const kuzatuvlar = useMemo(() => kuz.data?.qatorlar ?? [], [kuz.data]);
  const narxliSoni = useMemo(() => kirimlar?.filter((x) => x.narx != null).length ?? 0, [kirimlar]);
  // Smeta narxi faqat solishtiradigan haqiqiy narx bo'lganda (yoki «Narx harakati» da) kerak — serverdagi tayyor keshdan.
  const idlar = useMemo(() => obyektlar.map((o) => o.id).slice(0, 60), [obyektlar]);
  const pakIdlar = bolim === 'harakat' ? (obyekt ? [obyekt] : []) : narxliSoni ? idlar : [];
  const pak = useQuery({ queryKey: ['taminot-nazorat', 'paket', kid, pakIdlar], enabled: pakIdlar.length > 0, staleTime: 10 * YANGI_MS, queryFn: () => obyektPaketlari(kid, pakIdlar) });
  const katalog = useQuery({ queryKey: ['taminot-nazorat', 'katalog', kid], enabled: bolim === 'harakat' && !!obyekt, staleTime: 10 * YANGI_MS, queryFn: () => katalogNarxlari(kid) });

  // Yozish huquqi serverdan (sessiya); aniqlab bo'lmasa forma ochiq qoladi va server o'zi rad etadi.
  const ombor = useQuery({ queryKey: ['taminot-nazorat', 'huquq', kid], enabled: bolim === 'narxsiz' || bolim === 'yopilgan', staleTime: 10 * YANGI_MS, queryFn: () => omborHuquqi(kid) });
  const kalitOl = useMemo(() => sinonimXaritasi(ombor.data?.lugat ?? []), [ombor.data]);

  const dan = davrBoshi(bugunToshkent(), davr);
  const davrda = useMemo(() => bittaNds((kirimlar ?? []).filter((x) => (!dan || x.sana >= dan) && (obyekt == null || x.obyektId === obyekt))), [kirimlar, dan, obyekt]);
  const taxminiy = useMemo(() => davrda.kirimlar.filter((x) => x.narx != null && x.ishonch === 'taxminiy').length, [davrda]);
  const smeta = useMemo(() => smetaNarxlari(pak.data ?? []), [pak.data]);
  const n = useMemo(() => nazoratHisobla(davrda.kirimlar, smeta, obyekt), [davrda, smeta, obyekt]);
  const narxsizlar = useMemo(() => (kirimlar ?? []).filter((x) => obyekt == null || x.obyektId === obyekt), [kirimlar, obyekt]);
  const harakat = useMemo(() => { const p = pak.data?.find((x) => x.obyektId === obyekt); return p && kirimlar ? narxHarakatiQur(p.paket, bittaNds(kirimlar).kirimlar, katalog.data ?? [], kuzatuvlar.filter((x) => x.manba === 'faktura')) : null; }, [pak.data, obyekt, kirimlar, katalog.data, kuzatuvlar]);
  const nomlar = useMemo(() => new Map(obyektlar.map((o) => [o.id, o.nom])), [obyektlar]);
  const obyektNomi = (id: number | null) => (id == null ? t('Markaziy ombor') : nomlar.get(id) ?? `#${id}`);
  const davrNarxsiz = useMemo(() => (kirimlar ?? []).filter((x) => x.narx == null && (!dan || x.sana >= dan) && (obyekt == null || x.obyektId === obyekt)), [kirimlar, dan, obyekt]);
  const juft = useQuery({ queryKey: ['taminot-nazorat', 'juft', kid], enabled: davrNarxsiz.length > 0, staleTime: 60_000, retry: false, queryFn: () => ol(narxJuftlari(kid)) });
  const sabab = useMemo(() => narxsizSabablari(davrNarxsiz, kuzatuvlar, juftXaritasi(juft.data ?? [])), [davrNarxsiz, kuzatuvlar, juft.data]);
  const m = tanlangan ? n.materiallar.find((x) => x.kalit === tanlangan) : undefined;

  useSahifaKontekst(sahifaHolati({ kalit: 'taminot-nazorat', kompaniyaId: kid, filtr: { bolim, davr, ...(m ? { material: m.nomi.slice(0, 40), xulosa: `${m.xulosa.daraja}: ${m.xulosa.sabablar.map((s) => s.kod + (s.foiz == null ? '' : ` ${Math.round(s.foiz)}%`)).join(', ')}`.slice(0, 40) } : {}) } }));

  const yangila = () => { for (const x of ['iz', 'kuzatuv', 'juft', 'huquq', 'f2-iz']) void qc.invalidateQueries({ queryKey: ['taminot-nazorat', x, kid] }); };
  const xato = iz.error ?? kirim.error ?? kuz.error;
  const tanla = (b: Bolim) => { setBolim(b); setTanlangan(null); };

  return <Sahifa sarlavha="Ta’minot nazorati" tavsif="Material narxi qanday o‘zgargan, kim qimmat sotgan va qancha ortiqcha to‘langan. Narxlar QQS siz." onYangila={yangila} yangilanmoqda={iz.isFetching || kirim.isFetching || kuz.isFetching}>
    <div className="flex max-w-[1100px] flex-col gap-4 pt-2">
      {xato && <p role="alert" className="m-0 text-[14px] text-danger">{t(xato instanceof Error ? xato.message : 'Ma’lumotni yuklab bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.')}</p>}
      {!kirimlar && !xato && <Skelet qatorlar={5} />}
      {kirimlar && <>
        <Qamrov n={n} sabab={sabab} chetda={davrda.chetda} nomalum={davrda.nomalum} taxminiy={taxminiy} narxRuxsat={kuz.data?.ruxsat ?? true} onNarx={bolim === 'narxsiz' ? undefined : () => tanla('narxsiz')} />
        <div className="flex flex-wrap items-center gap-2">
          <select className="h-[44px] min-w-0 max-w-full rounded-md border border-[var(--border-strong)] px-3 text-[14px]" aria-label={t('Obyekt')} value={obyekt ?? ''} onChange={(e) => { setObyekt(Number(e.target.value) || null); setTanlangan(null); }}>
            <option value="">{t('Hamma obyektlar')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select>
          {(bolim === 'material' || bolim === 'taminotchi') && <div className="flex flex-wrap gap-1" role="group" aria-label={t('Davr')}>{DAVR.map(([k, nom]) => <button key={k} type="button" aria-pressed={davr === k} className={`fz-btn min-h-[44px] ${davr === k ? 'fz-btn--primary' : ''}`} onClick={() => setDavr(k)}>{t(nom)}</button>)}</div>}
        </div>
        <div className="flex flex-wrap gap-1 border-b border-border" role="group" aria-label={t('Bo‘lim')}>{BOLIM.map(([k, nom]) => <button key={k} type="button" aria-pressed={bolim === k}
          className={`min-h-[44px] border-b-2 px-3 text-[14px] ${bolim === k ? 'border-accent font-semibold text-text' : 'border-transparent text-text-dim'}`} onClick={() => tanla(k)}>{t(nom)}</button>)}</div>
        {bolim === 'material' && (m ? <MaterialKarta m={m} kid={kid} kuzatuvlar={kuzatuvlar} obyektNomi={obyektNomi} onOrqaga={() => setTanlangan(null)} /> : <Materiallar n={n} onTanla={setTanlangan} />)}
        {bolim === 'taminotchi' && <Taminotchilar n={n} />}
        {bolim === 'harakat' && !obyekt && <p className="m-0 text-[14px]">{t('Yuqoridan obyektni tanlang: smeta, katalog va haqiqiy xarid narxi chorakma-chorak ko‘rsatiladi.')}</p>}
        {bolim === 'harakat' && !!obyekt && pak.isLoading && <Skelet qatorlar={5} />}
        {bolim === 'harakat' && !!obyekt && harakat && <NarxHarakatiKorinish h={harakat} onNarxKiritish={() => { setObyekt(null); tanla('narxsiz'); }} />}
        {bolim === 'harakat' && !!obyekt && !pak.isLoading && !harakat && <p className="m-0 text-[14px]">{t('Bu obyektning smeta narxlari hali hisoblanmagan. Obyekt sahifasidagi «Narx dinamikasi» bo‘limida «Qayta hisoblash» ni bosing.')}</p>}
        {bolim === 'yopilgan' && <ArzonYopilgan kid={kid} obyekt={obyekt} kuzatuvlar={kuzatuvlar} kalitOl={kalitOl} obyektNomi={obyektNomi} />}
        {bolim === 'narxsiz' && <NarxsizKirimlar kompaniyaId={kid} kirimlar={narxsizlar} yozaOladi={ombor.data?.yozaOladi ?? true} kuzatuvlar={kuzatuvlar} onYozildi={yangila} />}
      </>}
    </div>
  </Sahifa>;
}

const SABABLAR: [keyof NarxsizSabab, string][] = [['nomTopilmadi', 'shu nom bo‘yicha tizimda narx yo‘q (1C dagi nomi boshqacha bo‘lishi mumkin)'], ['sanaUzoq', 'narx bor, lekin kirimdan 3 oydan uzoq'], ['yozilmagan', '3 oy ichida narx bor, lekin kirimga yozilmagan (ta’minotchi boshqa yoki ikki xil narx)'], ['nomsiz', 'kirimda nom yoki birlik yozilmagan']];

function Qamrov({ n, sabab, chetda, nomalum, taxminiy, narxRuxsat, onNarx }: { n: Nazorat; sabab: NarxsizSabab; chetda: number; nomalum: number; taxminiy: number; narxRuxsat: boolean; onNarx?: () => void }) {
  const [nega, setNega] = useState(false); const narxli = n.narxliSoni + chetda;
  return <div className="flex flex-col gap-2 text-[14px]">
    <p className="m-0" data-testid="qamrov">{t('{j} ta kirimdan {n} tasida narx bor.', { j: n.kirimSoni, n: narxli })}
      {narxli === 0 && n.kirimSoni > 0 && ` ${t('Narx yozilmaguncha tizim hech kimni baholay olmaydi.')}`}</p>
    {narxRuxsat && SABABLAR.some(([k]) => sabab[k] > 0) && <div className="text-[13px]" data-testid="narxsiz-sabab"><p className="m-0">{t('{n} ta kirimda narx yo‘q. Sababi:', { n: SABABLAR.reduce((a, [k]) => a + sabab[k], 0) })}</p>
      <ul className="m-0 mt-1 max-w-[75ch] list-disc pl-5 text-text-dim">{SABABLAR.filter(([k]) => sabab[k] > 0).map(([k, matni]) => <li key={k}><b className="tabular-nums text-text">{sabab[k]}</b> — {t(matni)}</li>)}</ul></div>}
    {!narxRuxsat && <p className="m-0 text-[13px] text-warn">{t('Narxlarni ko‘rishga ruxsatingiz yo‘q — ular «noma’lum» bo‘lib turadi.')}</p>}
    {(nomalum > 0 || taxminiy > 0) && <p className="m-0 max-w-[75ch] text-[13px] text-text-dim">{nomalum > 0 && t('{n} ta narxning QQS holati yozilmagan: ular faqat bir-biri bilan solishtiriladi.', { n: nomalum })}{chetda > 0 && ` ${t('QQS holati boshqacha bo‘lgan {n} ta narx solishtirilmadi.', { n: chetda })}`}{taxminiy > 0 && ` ${t('{n} ta narx taxminiy: o‘z hujjatidan emas, o‘rtacha yoki yaqin oydagi fakturadan olingan.', { n: taxminiy })}`}</p>}
    <p className="m-0">{t('Ortiqcha to‘langan (taxmin)')}: <b className="tabular-nums" data-testid="ortiqcha">{n.ortiqcha.summa == null ? t('noma’lum') : pul(n.ortiqcha.summa)}</b>{' '}
      <button type="button" className="min-h-[32px] text-accent underline" aria-expanded={nega} onClick={() => setNega(!nega)}>{t('qanday hisoblandi?')}</button></p>
    {nega && <p className="m-0 max-w-[75ch] text-[13px] text-text-dim">{t('Har bir kirimda: narx minus shu oyda boshqa ta’minotchilar bergan o‘rta narx, ko‘paytirilgan miqdorga; faqat qimmat olinganlari qo‘shiladi. Solishtirilgan kirim: {s} ta, kamida {k} ta kerak. Bu buxgalteriya hisobi emas, taxmin.', { s: n.ortiqcha.solishtirilgan, k: n.ortiqcha.kerak })}
      {n.tashlangan > 0 && ` ${t('{n} ta kirimda nom yoki birlik yo‘q — hisobga kirmadi.', { n: n.tashlangan })}`}</p>}
    {onNarx && narxli < n.kirimSoni && <button type="button" className={`fz-btn min-h-[44px] self-start ${narxli === 0 ? 'fz-btn--primary' : ''}`} onClick={onNarx}>{t('Narx kiritish')} ({n.kirimSoni - narxli})</button>}
  </div>;
}

function Materiallar({ n, onTanla }: { n: Nazorat; onTanla: (k: string) => void }) {
  const [qidir, setQidir] = useState(''); const [daraja, setDaraja] = useState<Daraja | null>(null); const [soni, setSoni] = useState(40); const [nega, setNega] = useState<string | null>(null);
  const q = nomKaliti(qidir);
  const r = n.materiallar.filter((m) => (!daraja || m.xulosa.daraja === daraja) && (!q || nomKaliti(m.nomi).includes(q)));
  const sanoq = (d: Daraja) => n.materiallar.filter((m) => m.xulosa.daraja === d).length;
  if (!n.materiallar.length) return <p className="m-0 text-[14px]">{t('Bu davrda kirim yo‘q. Davrni kengaytiring yoki boshqa obyektni tanlang.')}</p>;
  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap items-center gap-2">
      <input className="h-[44px] w-full rounded-md border border-[var(--border-strong)] px-3 text-[14px] sm:w-72" placeholder={t('Material qidirish')} aria-label={t('Material qidirish')} value={qidir} onChange={(e) => setQidir(e.target.value)} />
      {(['shubhali', 'kuzatuv', 'normal', 'kam'] as const).map((d) => <button key={d} type="button" aria-pressed={daraja === d} disabled={!sanoq(d) && daraja !== d} className={`fz-btn min-h-[44px] ${daraja === d ? 'fz-btn--primary' : ''}`} onClick={() => setDaraja(daraja === d ? null : d)}>{t(DARAJA[d].nom)} {sanoq(d)}</button>)}
    </div>
    <ul className="m-0 list-none p-0" aria-label={t('Materiallar')}>{r.slice(0, soni).map((m) => <li key={m.kalit} className="border-b border-border py-3" data-testid="material">
      <button type="button" className="grid w-full grid-cols-[1fr_auto] items-start gap-x-3 text-left" onClick={() => onTanla(m.kalit)}>
        <span className="min-w-0 break-words text-[15px] font-medium">{m.nomi}, {m.birligi}</span>
        <span className="flex items-center gap-1 text-right text-[15px] font-medium tabular-nums">{pul(m.oxirgi?.narx)}<ChevronRight size={16} aria-hidden="true" className="text-text-mute" /></span>
        <span className="col-span-2 mt-1 text-[14px]"><b className={DARAJA[m.xulosa.daraja].cl}>{t(DARAJA[m.xulosa.daraja].nom)}.</b> {m.xulosa.sabablar.filter((s, i) => i === 0 || s.kod === 'BOZOR' || s.kod === 'BOSHQALAR_HAM').map(sababMatni).join(' ')}</span>
        <span className="col-span-2 mt-1 text-[12px] text-text-dim">
          {m.narxliSoni > 0 && `${pul(m.min)} — ${pul(m.max)}, ${t('o‘rta')} ${pul(m.mediana)} · `}{t('{n} ta kirim', { n: m.kirimSoni })} · {t('{n} ta ta’minotchi', { n: m.taminotchilar.length })}
          {m.smeta != null && ` · ${t('smeta')} ${pul(m.smeta)}${m.smetaFarq != null ? ` (${foiz(m.smetaFarq, true)})` : ''}`}{m.xavf ? ` · ${t('xavf ostida')} ${pul(m.xavf)}` : ''}</span>
      </button>
      <button type="button" className="mt-1 flex min-h-[32px] items-center gap-1 text-[13px] text-accent" aria-expanded={nega === m.kalit} onClick={() => setNega(nega === m.kalit ? null : m.kalit)}>{t('nega?')}<ChevronDown size={14} aria-hidden="true" /></button>
      {nega === m.kalit && <div className="max-w-[75ch] text-[13px]">
        <ul className="m-0 list-disc pl-5">{m.xulosa.sabablar.map((s) => <li key={s.kod}>{sababMatni(s)}</li>)}</ul>
        <p className="m-0 mt-2 font-medium">{t('Qoida')}</p><ul className="m-0 list-disc pl-5 text-text-dim">{qoidaQatorlari().map((x) => <li key={x}>{x}</li>)}</ul></div>}
    </li>)}</ul>
    {!r.length && <p className="m-0 text-[14px] text-text-dim">{t('Bunday material topilmadi.')}</p>}
    {r.length > soni && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={() => setSoni(soni + 60)}>{t('Yana ko‘rsatish')} ({r.length - soni})</button>}
  </div>;
}

function Taminotchilar({ n }: { n: Nazorat }) {
  const [soni, setSoni] = useState(40);
  if (!n.taminotchilar.length) return <p className="m-0 text-[14px]">{t('Bu davrdagi kirimlarda ta’minotchi yozilmagan.')}</p>;
  return <div className="flex flex-col gap-3"><ul className="m-0 list-none p-0">{n.taminotchilar.slice(0, soni).map((x) => <li key={x.kalit} className="border-b border-border py-3 text-[14px]">
    <div className="grid grid-cols-[1fr_auto] gap-x-3"><span className="min-w-0 break-words text-[15px] font-medium">{x.nom}</span><span className="text-right tabular-nums">{x.ulush == null ? t('ulushi noma’lum') : t('xaridning {f} qismi', { f: foiz(x.ulush) })}</span></div>
    <p className="m-0 mt-1"><b className={DARAJA[x.xulosa.daraja].cl}>{t(DARAJA[x.xulosa.daraja].nom)}.</b> {taminotchiMatni(x.xulosa, x.ortachaFarq, x.qimmatSoni, x.solishtirilgan)}</p>
    <p className="m-0 mt-1 text-[12px] text-text-dim">{t('{n} ta kirim', { n: x.kirimSoni })} · {t('xarid')} {pul(x.summa)}{x.ortiqcha ? ` · ${t('ortiqcha')} ${pul(x.ortiqcha)}` : ''}{x.trend != null ? ` · ${t('narxi davr ichida')} ${foiz(x.trend, true)}` : ''}</p>
    {x.yagona.length > 0 && <p className="m-0 mt-1 break-words text-[12px] text-text-dim">{t('Faqat shundan olinadi')}: {x.yagona.slice(0, 5).map((y) => `${y.nomi} (${y.birligi})`).join(', ')}{x.yagona.length > 5 ? ` +${x.yagona.length - 5}` : ''}</p>}</li>)}</ul>
    {n.taminotchilar.length > soni && <button type="button" className="fz-btn min-h-[44px] self-start" onClick={() => setSoni(soni + 60)}>{t('Yana ko‘rsatish')} ({n.taminotchilar.length - soni})</button>}</div>;
}

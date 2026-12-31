/**
 * BugunBolimi.tsx — buyurtmachining «Bugun» uyi (ZakazchikKabinet tepasida): 6 ta katta tugma, «sizdan nima kutilmoqda»,
 * obyektlar portfeli (shartnoma, smeta, pudratchi hisoboti bo'yicha fakt, tasdiqlangan F2, Forma-3, to'langan, qarz) va oylik hisobot.
 * Manba: t2_zakazchik_bugun_v1 (server grant bo'yicha qirqadi). Pul: ma'lum bo'lmagan = «—» (0 emas); QQS bilan avval.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { bugunOl, type Bugun, type BugunObyekt } from '../../api/t2-tomon';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { diskJoy } from '../../lib/disk-joy';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { Bolim, PulsizIzoh } from './tomon-ui';
import { pulsizJavob } from './pul-yopiq';
import { TolovXabariYozish } from './TolovXabarlari';
import { tolovXabariHuquqi } from './tolov-huquqi';
import { MuddatSatri, ObyektKichikFoto } from './ObyektHolatRasmi';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { EKRAN_USTUNLAR, TAQDIM_RESURS_NOMI, etiborBelgisi, kutishJami, portfelJami, pudratchiBoyicha, umumiyShartnoma, ustunQiymati, yopilmaganAvans, SHARTNOMA_USTUNLARI, type PortfelUstun } from './bugun-yordam';
import { pul, tugma } from './tomon-yordam';
import { YuklashXatosi } from './YuklashXatosi';
import BuyurtmachiUchSon, { ObyektYoli } from './BuyurtmachiUchSon';
import { ayirma2 } from '../../lib/hisob-yadro';
import { QabulBelgisiz } from '../../lib/raqam-manba/QabulBelgisiz';
import { SmetaShartnoma } from './PulHolati';
import { SverkaOyna, SverkaTugma } from './AktSverka';
import { pulHolati, qarzAvansJami, smetaFarqi } from './pul-holati';

const USTUN_NOMI: Partial<Record<PortfelUstun, string>> = {
  shartnoma: 'Shartnoma (QQS bilan)', smeta_qqs: 'Smeta (QQS bilan)', fakt_qqs: 'Fakt — pudratchi hisoboti (QQS bilan)', f2_qqs: 'F2 — pudratchi tasdiqlagan (QQS bilan, ustama bilan)',
  f3: 'Forma-3 (QQS bilan)', tolangan: 'Pudratchiga to‘landi (QQS bilan)', qarz: 'To‘lashim kerak (QQS bilan)',
};
function Katta({ nom, son, izoh, yol, rang, onClick }: { nom: string; son?: number; izoh: string; yol?: string; rang?: string; onClick?: () => void }) {
  const ichi = (
    <>
      <span className="flex items-center gap-2 text-[15px] font-semibold">{t(nom)}{son != null && son > 0 && <span className={`fz-chip ${rang ?? 'fz-chip--warn'}`}>{son}</span>}</span>
      <span className="text-xs text-text-dim">{t(izoh)}</span>
    </>
  );
  const sinf = 'fz-card flex min-h-[84px] flex-col justify-center gap-1 p-4 text-left hover:border-accent';
  return yol ? <Link to={yol} className={sinf}>{ichi}</Link> : <button type="button" className={sinf} onClick={onClick}>{ichi}</button>;
}

export default function BugunBolimi({ kompaniyaId, kompaniyaNomi }: { kompaniyaId: number; kompaniyaNomi: string }) {
  const [d, setD] = useState<Bugun | null>(null);
  const [xato, setXato] = useState('');
  // Obyekt sukut bo'yicha TANLANMAYDI: pul xabari adashib boshqa obyektga ketmasin. null = forma yopiq, 0 = obyekt tanlanmagan.
  const { joriy } = useKompaniya();
  const huquq = tolovXabariHuquqi(joriy?.permissions);
  const [tolovObyekt, setTolovObyekt] = useState<number | null>(huquq === 'asosiy_ish' ? 0 : null);
  const [band, setBand] = useState(false);
  const ol = useCallback(async () => {
    const r = await bugunOl(kompaniyaId);
    if (r.ok) { setD(r.natija); setXato(''); } else setXato(r.error);
  }, [kompaniyaId]);
  // Kompaniya almashganda eski kompaniya raqamlari qolib ketmasin; yuklanguncha skelet.
  useEffect(() => { setD(null); setXato(''); setTolovObyekt(huquq === 'asosiy_ish' ? 0 : null); void ol(); }, [ol, huquq]);

  const kutish = useMemo(() => (d ? kutishJami(d.kutayotgan) : null), [d]);
  const jami = useMemo(() => (d ? portfelJami(d.obyektlar) : null), [d]);
  const guruhlar = useMemo(() => (d ? pudratchiBoyicha(d) : []), [d]);
  const qa = useMemo(() => (d ? qarzAvansJami(d.obyektlar) : null), [d]);
  // Shartnoma bo'yicha bittadan (pul shartnoma darajasida): akt-sverka va smeta/shartnoma farqi.
  const shartnomalar = useMemo(() => (d ? d.obyektlar.filter((o, i) => d.obyektlar.findIndex((x) => x.aloqa_id === o.aloqa_id && (o.shartnoma_id == null ? x.obyekt_id === o.obyekt_id : x.shartnoma_id === o.shartnoma_id)) === i) : []), [d]);
  const sverkalik = shartnomalar.filter((o) => o.f3 != null || o.tolangan != null);
  // ?sverka=1 — «Akt-sverka» havolasidan kelganda: bitta shartnoma bo'lsa darrov ochiladi, bir nechta bo'lsa ro'yxatdan tanlanadi.
  const [qidiruv, setQidiruv] = useSearchParams();
  const sverkaSoralgan = qidiruv.get('sverka') === '1';
  const sverkaYop = () => { const q = new URLSearchParams(qidiruv); q.delete('sverka'); setQidiruv(q, { replace: true }); };
  // Ustun faqat bitta obyektda ham qiymat bo'lsa chiziladi (hech kimga ochilmagan ko'rsatkich ustuni ko'rinmaydi).
  // Pul huquqi yo'q a'zoga: pudratchi OCHGAN ko'rsatkichlar «—» bilan (akt soni qoladi), qoldiq (qarz) hisoblanmaydi.
  const pulsiz = pulsizJavob(d);
  const korinadigan = useMemo(() => EKRAN_USTUNLAR.filter((u) => d && d.obyektlar.some((o) => (pulsizJavob(d) ? ochilganUstun(o, u) : ustunQiymati(o, u) != null || (u === 'qarz' && o.f3 != null)))), [d]);
  async function hisobotYukla() {
    if (!d || band) return;
    setBand(true);
    try {
      const { zakazchikOylikHisobot } = await import('../../lib/zakazchik-hisobot');
      const x = await zakazchikOylikHisobot(d.obyektlar, { kompaniya: kompaniyaNomi, sana: d.sana });
      const r = await hujjatTokenBilan({ kompaniyaId, bytes: x.bytes, hujjat: 'ZAKAZCHIK_HISOBOT', disk: diskJoy({ tur: 'zakazchik_hisobot', kompaniyaId, oy: d.sana, faylNomi: x.faylNomi }), sabab: `Oylik hisobot ${d.sana}`, yacheykalar: x.yacheykalar }, () => downloadBlob(x.bytes, x.faylNomi));
      toast(r.ok ? (r.xabar || t('Yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
    } catch { toast(t('Hisobotni yig‘ib bo‘lmadi.'), 'danger'); }
    setBand(false);
  }

  if (xato) return <div data-testid="bugun-xato"><YuklashXatosi rol="status" xato={xato} qayta={() => { setXato(''); void ol(); }} /></div>;
  if (!d || !kutish || !jami) return <div className="skel h-24 rounded-xl" role="status" aria-label={t('Yuklanmoqda…')} data-testid="bugun-yuklanmoqda" />;
  const tolovForma = huquq !== 'yoq' && tolovObyekt != null
    ? <TolovXabariYozish key={tolovObyekt} kompaniyaId={kompaniyaId} obyektlar={d.obyektlar} tanlangan={tolovObyekt || null} onOzgardi={() => void ol()} /> : null;
  return (
    <div className="space-y-4" data-testid="bugun-bolimi">
      {pulsiz && <PulsizIzoh />}
      <BuyurtmachiUchSon kompaniyaId={kompaniyaId} d={d} />
      {sverkaSoralgan && sverkalik.length === 1 && <SverkaOyna kid={kompaniyaId} o={sverkalik[0]} pulsiz={pulsiz} yop={sverkaYop} />}
      <section aria-label={t('Bugun')} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Katta nom="Hujjatlar: qabul / qaytarish" son={kutish.hujjat} izoh="Forma-2, Forma-3, АОСР — sizning qaroringiz kutilmoqda" yol="/admin/taqdimlar" />
        <Katta nom="Murojaatlar" son={kutish.murojaatJavob + kutish.murojaatTekshiruv} izoh="Javob berish yoki bajarilganini tekshirish" yol="/admin/murojaatlar" />
        <Katta nom="Predpisaniya / remark berish" son={kutish.kechikkan} rang="fz-chip--danger" izoh="Muddat va foto-dalil bilan; muddati o‘tganlar qizil" yol="/admin/murojaatlar?yangi=predpisaniya" />
        {huquq !== 'yoq' && <Katta nom="To‘lov xabari" son={d.kutayotgan.tolov_xabar_kutilmoqda} izoh="Forma-3 bo‘yicha to‘lagan summangizni yozing" onClick={() => setTolovObyekt(0)} />}
        <Katta nom="Oylik hisobot (Excel)" izoh={band ? 'Yig‘ilmoqda…' : 'Butun portfel bo‘yicha, bitta fayl'} onClick={() => void hisobotYukla()} />
        <Katta nom="Pudratchilar va ruxsatlar" izoh="Kim bilan ulangansiz, nimani ko‘rasiz" yol="/admin/aloqalar" />
      </section>

      {/* Buxgalterning asosiy ishi shu — uzun jadval ostida emas, tugmalardan keyin darrov. */}
      {huquq === 'asosiy_ish' && tolovForma}

      {sverkalik.length > 0 && (
        <Bolim sarlavha="Akt-sverka">
          <div className="flex flex-wrap items-center gap-2" data-testid="sverka-royxat">{sverkalik.map((o) => <SverkaTugma key={`${o.aloqa_id}-${o.obyekt_id}`} kid={kompaniyaId} o={o} pulsiz={pulsiz} matn={`${o.qarshi_nom} · ${o.shartnoma_raqam ? '№ ' + o.shartnoma_raqam : o.obyekt_nom}`} />)}</div>
        </Bolim>
      )}
      {shartnomalar.filter((o) => smetaFarqi(o, d.obyektlar)).map((o) => <SmetaShartnoma key={o.obyekt_id} o={o} barchasi={d.obyektlar} />)}

      {d.obyektlar.length === 0 && <p className="text-sm text-text-dim">{t('Portfel bo‘sh: pudratchi sizga obyektni ochgach shu yerda ko‘rinadi.')}</p>}
      {d.obyektlar.length > 0 && (
        <Bolim sarlavha="Portfel: obyektlar bo‘yicha" amal={<span className="text-xs text-text-dim">{t('Bugungi sana')}: {d.sana}</span>}>
          {Object.keys(d.kutayotgan.taqdim).length > 0 && (
            <p className="mb-2 text-xs text-text-dim">{t('Qaror kutayotgan')}: {Object.entries(d.kutayotgan.taqdim).map(([k, n]) => `${t(TAQDIM_RESURS_NOMI[k] ?? k)} — ${n}`).join(' · ')}</p>)}
          <div className="fz-table-wrap"><table className="fz-table min-w-[1100px]">
            <thead><tr><th>{t('Obyekt')}</th>{korinadigan.map((u) => <th key={u} className="fz-c-num">{t(USTUN_NOMI[u] ?? u)}</th>)}<th>{t('Holat')}</th><th /></tr></thead>
            <tbody>
              {guruhlar.map((g) => [
                <tr key={`g${g.id}`}><td colSpan={korinadigan.length + 3} className="bg-surface-2 text-xs font-semibold">{g.nom}</td></tr>,
                ...g.obyektlar.map((o) => <Qator key={o.obyekt_id} o={o} pulsiz={pulsiz} ustunlar={korinadigan} avans={yopilmaganAvans(o, d.obyektlar)} umumiy={umumiyShartnoma(o, d.obyektlar)} onTolov={huquq === 'yoq' ? null : () => setTolovObyekt(o.obyekt_id)} />),
              ])}
              {!pulsiz && <tr className="fz-row-total"><td>{t('Jami')}</td>{korinadigan.map((u) => (
                <td key={u} className="fz-c-num">{u === 'qarz' && qa ? (<>{qa.qarz == null ? '—' : pul(qa.qarz)}{(qa.avans ?? 0) > 0 && <span className="block text-[11px] text-warn" data-testid="jami-avans">{t('avans / ortiqcha to‘lov')}: {pul(qa.avans)}</span>}</>) : jami[u].summa == null ? '—' : pul(jami[u].summa)}{jami[u].nomalum > 0 && <span className="block text-[10px] text-warn">{t('{n} ta obyektda noma’lum', { n: jami[u].nomalum })}</span>}</td>))}<td /><td /></tr>}
            </tbody>
          </table></div>
          {!pulsiz && <><p className="mt-2 text-[11px] text-text-mute">{t('«—» = noma’lum yoki pudratchi bu ko‘rsatkichni sizga ochmagan (nol emas). Fakt — pudratchi o‘zi kiritgan hisobot; sertifikatlangan emas. Tasdiqlanmagan to‘lov xabari qarzdan ayirilmaydi.')}</p>
          <p className="mt-1 text-[11px] text-text-mute">{t('F2 — pudratchi o‘z ichida tasdiqlagan; bu sizning qabulingiz emas. «Avans (hali yopilmagan)» — hisoblangan: to‘langan − shu F2, QQS bilan.')}</p>
          {d.obyektlar.some((o) => o.f2?.qabul_qqs !== undefined) && <p className="mt-1 text-[11px] text-text-mute">{t('«To‘lashim kerak» = qabul qilingan (platformada qabul yoki imzolangan Forma-3) F2 − to‘lov. Qabul kutayotgan F2 alohida ko‘rsatiladi.')}</p>}</>}
        </Bolim>
      )}
      {huquq !== 'asosiy_ish' && tolovForma}
    </div>
  );
}

/** Ko'rsatkich pudratchi tomonidan ochilganmi (qiymati kelmagan bo'lsa ham). Qoldiq bu yerga kirmaydi. */
const ochilganUstun = (o: BugunObyekt, u: PortfelUstun): boolean =>
  u === 'shartnoma' ? o.shartnoma_id != null : u === 'qarz' ? false : (u === 'f3' || u === 'tolangan' ? o[u] : u === 'smeta_qqs' ? o.smeta : u === 'fakt_qqs' ? o.fakt : o.f2) != null;

const KICHIK: Partial<Record<PortfelUstun, [PortfelUstun, PortfelUstun]>> = {
  smeta_qqs: ['smeta_ustamali', 'smeta_ustamasiz'], fakt_qqs: ['fakt_ustamali', 'fakt_ustamasiz'], f2_qqs: ['f2_ustamali', 'f2_ustamasiz'],
};

/** Katak: asosiy qiymat (QQS bilan); paket ustunlarida ostida ustamali va ustamasiz (QQS siz) kichik qatorda. */
function Hujayra({ o, u }: { o: BugunObyekt; u: PortfelUstun }) {
  const q = ustunQiymati(o, u);
  const kichik = KICHIK[u];
  const paket = u === 'smeta_qqs' ? o.smeta : u === 'fakt_qqs' ? o.fakt : u === 'f2_qqs' ? o.f2 : null;
  const nx = paket && 'narxsiz_soni' in paket ? paket.narxsiz_soni : 0;
  const kutilmoqda = o.f2?.qabul_qqs != null ? ayirma2(o.f2.qqs_bilan, o.f2.qabul_qqs) : null;
  return (
    <>
      {q == null ? '—' : u === 'qarz' && q < 0 ? <span className="text-warn">{t('avans / ortiqcha to‘lov')}: {pul(-q)}</span> : pul(q)}
      {u === 'qarz' && o.f2?.qabul_belgisiz && <QabulBelgisiz amal={false} />}
      {u === 'qarz' && q != null && o.tolangan?.summa != null && (
        <span className="block text-[10px] text-text-mute" data-testid="qarz-hisob">{t('hisob asosi')} {pul(pulHolati(o).asos)} · {t('to‘lov')} {pul(o.tolangan.summa)}</span>)}
      {kichik && q != null && (
        <span className="block text-[10px] text-text-mute">
          {t('QQSsiz')} — {t('ustamali')}: {pul(ustunQiymati(o, kichik[0]))}
        </span>)}
      {u === 'f2_qqs' && o.f2 && <span className="block text-[10px] text-text-mute">{o.f2.soni} {t('ta akt')}</span>}
      {u === 'f2_qqs' && (kutilmoqda ?? 0) > 0 && <span className="block text-[10px] text-warn" data-testid="qabul-kutilmoqda">{t('qabul kutilmoqda')}: {pul(kutilmoqda)}</span>}
      {!!nx && <span className="block text-[10px] text-warn">{t('narxsiz qator: {n} ta', { n: nx })}</span>}
    </>
  );
}
function Qator({ o, pulsiz, ustunlar, avans, umumiy, onTolov }: { o: BugunObyekt; pulsiz: boolean; ustunlar: readonly PortfelUstun[]; avans: number | null; umumiy: boolean; onTolov: (() => void) | null }) {
  const b = etiborBelgisi(o);
  return (
    <tr>
      <td className="font-medium"><div className="flex items-start gap-2"><ObyektKichikFoto foto={o.foto} /><div className="min-w-0"><Link to={`/admin/zakazchik/obyekt/${o.aloqa_id}/${o.obyekt_id}`} className="text-accent underline">{o.obyekt_nom}</Link>
        {o.shartnoma_raqam && <span className="block text-[10px] text-text-mute">№ {o.shartnoma_raqam}</span>}
        <MuddatSatri muddat={o.muddat} /></div></div>
        {!pulsiz && <ObyektYoli o={o} umumiy={umumiy} />}</td>
      {ustunlar.map((u) => <td key={u} className={`fz-c-num ${u === 'qarz' && o.qarz != null && o.qarz > 0 ? 'text-danger font-semibold' : ''}`}><Hujayra o={o} u={u} />
        {umumiy && SHARTNOMA_USTUNLARI.includes(u) && <span className="block text-[10px] text-text-mute">{t('shartnoma bo‘yicha')}</span>}
        {u === 'tolangan' && avans != null && <span className="block text-[10px] text-warn" data-testid="avans">{t('shundan avans (hali yopilmagan)')}: {pul(avans)} <span className="text-text-mute">({t('hisoblangan')})</span></span>}</td>)}
      <td className="text-xs">
        {b === 'qaror' && <Link to="/admin/taqdimlar" className="fz-chip fz-chip--warn">{o.kutayotgan_taqdim} {t('hujjat kutmoqda')}</Link>}
        {b === 'qarz' && <span className="fz-chip fz-chip--danger">{t('qarz bor')}</span>}
        {b === 'murojaat' && <Link to="/admin/murojaatlar" className="fz-chip">{o.ochiq_murojaat} {t('ochiq murojaat')}</Link>}
        {o.xabar_kutilmoqda > 0 && <span className="block text-[10px] text-text-dim">{t('kutilmoqda (tasdiqlanmagan)')}: {pul(o.xabar_kutilmoqda)}</span>}
      </td>
      <td>{onTolov && (o.f3 != null || o.tolangan != null) && <button type="button" className={tugma} onClick={onTolov}>{t('To‘lov xabari')}</button>}</td>
    </tr>
  );
}

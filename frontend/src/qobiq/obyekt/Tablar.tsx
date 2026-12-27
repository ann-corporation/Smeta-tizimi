/**
 * QOBIQ F2 — Obyekt tablari: Smeta va fakt, Fakt, Hujjatlar. Hisob-kitob YO'Q (sanoq/hajm holati xolos); pul — karta bosilganda
 * mavjud keshli `t2_kesh_financials_v1` + `PortfelSummaJuft` (ustamali katta, ustamasiz kichik, NDS siz — AGENTS §2b).
 * Og'ir sahifalar (smeta daraxti, F-2 reestri, AOSR, Nakopitelniy, Disk, fakt kiritish) — MAVJUD sahifa, tugma bilan, o'ng oynada.
 */
import { f2LifecycleLabels } from '../../lib/f2-lifecycle-workflow';
import type { PtoLifecycleStatus } from '../../api/t2-akt-lifecycle';
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { FmtN } from '../../lib/format';
import { PortfelSummaJuft } from '../../umumiy/ui/PortfelSummaJuft';
import { QiymatUchlik } from '../../umumiy/ui/QiymatUchlik';
import { ustamasizUchlik } from '../../lib/ustamali-summa';
import { eskirganYorliq } from '../../api/t2-nakopitelniy';
import { hmHajm } from '../../api/t2-hujjat-maydoni';
import type { NavKontekst } from '../../lib/nav/navFiltr';
import { AsbobOyna } from '../AsbobOyna';
import { QOBIQ_REESTR, obyektSahifaManzili, sahifaKalitKorinadi } from '../reestr';
import { useAosrBelgi, useDisk, useMoliya, usePaket } from './hooks';
import { RuxsatTsh } from './RuxsatTsh';
import { Nega } from '../../components/vizual/Nega';
import { negaObyekt } from '../../lib/vizual/nega';
import { hujjatTugmalari, ishlarFiltr, type IshHolati, type IshQator } from './obyekt-mantiq';

const karta = 'rounded-lg border border-border bg-surface px-3 py-3';
const h3 = 'mb-2 text-[13px] font-semibold uppercase tracking-wide text-text-dim';
const tugma = 'rounded-lg border border-border px-3 py-2 text-[14px] font-medium hover:bg-surface-2';
const asosiyTugma = 'rounded-lg bg-accent px-3 py-2 text-[14px] font-medium text-white hover:opacity-90';

function XatoQutisi({ xabar, qayta }: { xabar: string; qayta: () => void }) {
  return (
    <div role="alert" className={`${karta} text-[14px]`} data-testid="obyekt-xato">
      <p className="mb-2 text-warn">{xabar}</p>
      <button type="button" className={tugma} onClick={qayta}>{t('Qayta urinish')}</button>
    </div>
  );
}
const Skelet = () => <div className="flex flex-col gap-2 p-4" role="status" data-testid="obyekt-skelet"><div className="h-16 animate-pulse rounded-lg bg-surface-2" /><div className="h-32 animate-pulse rounded-lg bg-surface-2" /></div>;

/** Iframesiz bo'lmagan og'ir mavjud sahifa shu tab ichida (iframe zaxirasi) + «orqaga». Sahifa faqat tugma bosilganda yuklanadi. */
export function OgirOyna({ manzil, sarlavha, orqaga }: { manzil: string; sarlavha: string; orqaga: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="obyekt-ogir-oyna">
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <button type="button" aria-label={t('Orqaga')} onClick={orqaga} className="inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-surface-2"><ArrowLeft size={18} aria-hidden="true" /></button>
        <span className="text-[15px] font-medium">{sarlavha}</span>
      </div>
      <div className="min-h-0 flex-1"><AsbobOyna manzil={manzil} sarlavha={sarlavha} /></div>
    </div>
  );
}

/* ================= Smeta va fakt ================= */
type Metrika = 'smeta' | 'fakt' | 'f2' | 'ostatka';

function MoliyaPanel({ kid, oid, metrika }: { kid: number; oid: number; metrika: Metrika }) {
  const q = useMoliya(kid, oid, true);
  if (q.isPending) return <p className="text-[14px] text-text-dim" role="status">{t('Hisoblanmoqda…')}</p>;
  if (q.isError) return <XatoQutisi xabar={t('Summani o‘qib bo‘lmadi')} qayta={() => { void q.refetch(); }} />;
  if (!q.data.qator) return <p className="text-[14px] text-text-dim" role="status" data-testid="moliya-yangilanmoqda">{t('yangilanmoqda')}</p>;
  const m = q.data.qator[metrika];
  return (
    <div className="flex flex-col gap-1" data-testid="moliya-panel">
      {metrika === 'smeta'
        // Faqat Smeta kartasi: ustamali/QQS portfel hisobi (PortfelSummaJuft). Fakt/F-2/Qoldiq — smeta ustamasini ARALASHTIRMAYDI: faqat ustamasiz (to'g'ri xarajat), portfel so'rovisiz.
        ? <PortfelSummaJuft kompaniyaId={kid} obyektlar={[{ obyektId: oid }]} ustamasiz={m.known} />
        : <QiymatUchlik q={ustamasizUchlik(m.known)} yorliq={t('Ustamasiz (to‘g‘ri xarajat)')} nomalumSoni={m.unknown} />}
      {m.unknown > 0 && <span className="text-[12px] text-warn">{t('{n} ta qator narxsiz — summaga kirmagan', { n: m.unknown })}</span>}
      {q.data.yangilanmoqda && <span className="text-[12px] text-text-dim" data-testid="moliya-eskirgan">{eskirganYorliq(q.data.hisoblandi)}</span>}
    </div>
  );
}

export function SmetaFaktTab({ kid, oid, loyihaId, nk, ogirOch }: { kid: number; oid: number; loyihaId: number | null; nk: NavKontekst; ogirOch: (manzil: string, sarlavha: string) => void }) {
  const p = usePaket(oid);
  const [ochiq, setOchiq] = useState<Metrika | null>(null);
  const smetaYol = sahifaKalitKorinadi('holat', nk) ? obyektSahifaManzili('/admin/holat', oid, loyihaId, true) : null;
  if (p.isPending) return <Skelet />;
  if (p.isError) return <div className="p-4"><XatoQutisi xabar={p.error instanceof Error ? p.error.message : t('Obyekt paketini yuklab bo‘lmadi.')} qayta={() => { void p.refetch(); }} /></div>;
  const x = p.data; const nega = negaObyekt(x, oid);
  const kartalar: { kod: Metrika; nom: string; qiymat: string; izoh: string }[] = [
    { kod: 'smeta', nom: t('Smeta'), qiymat: t('{n} qator', { n: x.qatorSoni }), izoh: t('{n} ta ish', { n: x.ishSoni }) },
    { kod: 'fakt', nom: t('Fakt'), qiymat: `${x.boshlandi} / ${x.ishSoni}`, izoh: t('ish boshlangan') },
    { kod: 'f2', nom: t('F-2'), qiymat: t('{n} akt', { n: x.f2.length }), izoh: x.f2[0] ? `№${x.f2[0].raqam ?? '—'} · ${x.f2[0].oy ?? '—'}` : t('hali yo‘q') },
    { kod: 'ostatka', nom: t('Qoldiq'), qiymat: `${x.ishSoni - x.tugadi} / ${x.ishSoni}`, izoh: t('ish tugallanmagan') },
  ];
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="tab-holat">
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {kartalar.map((k) => (
          <button key={k.kod} type="button" data-testid={`karta-${k.kod}`} aria-expanded={ochiq === k.kod} onClick={() => setOchiq(ochiq === k.kod ? null : k.kod)}
            className={`${karta} text-left hover:bg-surface-2 ${ochiq === k.kod ? 'border-accent' : ''}`}>
            <span className="block text-[12px] text-text-dim">{k.nom}</span>
            <span className="block text-lg font-semibold tabular-nums">{k.qiymat}</span>
            <span className="block text-[12px] text-text-dim">{k.izoh}</span>
          </button>
        ))}
      </div>
      {nega && <div className="mb-4"><Nega m={nega} /></div>}
      {ochiq && <section className={`${karta} mb-4`} data-testid="karta-moliya"><h3 className={h3}>{kartalar.find((k) => k.kod === ochiq)?.nom}</h3><MoliyaPanel kid={kid} oid={oid} metrika={ochiq} /></section>}
      {x.nomalum > 0 && <p className="mb-3 text-[13px] text-warn" data-testid="holat-nomalum">{t('{n} ta ishning smeta hajmi yo‘q — bajarilish foizi hisoblanmaydi', { n: x.nomalum })}</p>}
      <section className="mb-4" data-testid="bolimlar">
        <h3 className={h3}>{t('Bo‘limlar')}</h3>
        {x.bolimlar.length === 0 && <p className="text-[14px] text-text-dim">{t('Bu obyektda smeta qatorlari yo‘q.')}</p>}
        <ul className="flex flex-col gap-2">
          {x.bolimlar.map((b) => (
            <li key={b.id} className={karta}>
              <div className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate text-[15px] font-medium">{b.nom || t('Bo‘limsiz')}</span><span className="text-[13px] tabular-nums text-text-dim">{b.boshlandi} / {b.ish}</span></div>
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-surface-2" aria-hidden="true"><div className="h-full bg-accent" style={{ width: `${b.ish ? Math.round((b.boshlandi / b.ish) * 100) : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      </section>
      {x.f2.length > 0 && (
        <section className="mb-4" data-testid="f2-royxat">
          <h3 className={h3}>{t('F-2 aktlar')}</h3>
          <ul className="flex flex-col gap-1">{x.f2.slice(0, 5).map((a) => <li key={a.aktId} className="text-[14px]">№{a.raqam ?? '—'} · {a.oy ?? '—'} · <span className="text-text-dim">{t(f2LifecycleLabels[a.holat as PtoLifecycleStatus] ?? a.holat ?? '—')}</span></li>)}</ul>
        </section>
      )}
      {smetaYol && <button type="button" data-testid="smeta-jadval" className={asosiyTugma} onClick={() => ogirOch(smetaYol, t('Smeta va fakt'))}>{t('Smeta jadvalini ochish')}</button>}
    </div>
  );
}

/* ================= Fakt ================= */
const HOLAT_NOMI: Record<IshHolati | 'hammasi', string> = { hammasi: 'Hammasi', boshlanmagan: 'Boshlanmagan', jarayonda: 'Jarayonda', tugagan: 'Tugagan', nomalum: 'Smeta hajmi yo‘q' };
const SAHIFA = 100;

function IshSatri({ x }: { x: IshQator }) {
  return (
    <li className={`${karta} flex items-center gap-3`} data-testid="fakt-qator" data-holat={x.holat}>
      <div className="min-w-0 flex-1"><span className="block truncate text-[15px]">{x.nom}</span><span className="text-[12px] text-text-dim">{x.kod ?? ''}</span></div>
      <div className="text-right text-[13px] tabular-nums">
        <div>{t('Smeta')}: <FmtN val={x.smetaHajm} /> {x.birlik}</div>
        <div>{t('Fakt')}: <FmtN val={x.faktHajm} /></div>
      </div>
      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[12px]">{t(HOLAT_NOMI[x.holat])}</span>
    </li>
  );
}

export function FaktTab({ oid, nk, ogirOch }: { oid: number; nk: NavKontekst; ogirOch: (manzil: string, sarlavha: string) => void }) {
  const p = usePaket(oid);
  const [holat, setHolat] = useState<IshHolati | 'hammasi'>('hammasi');
  const [q, setQ] = useState('');
  const [son, setSon] = useState(SAHIFA);
  const royxat = useMemo(() => (p.data ? ishlarFiltr(p.data.ishlar, holat, (m) => !q.trim() || qidiruvdaBor(m, q)) : []), [p.data, holat, q]);
  const faktYol = sahifaKalitKorinadi('fakt', nk) ? `/admin/fakt?obyekt=${oid}` : null;
  if (p.isPending) return <Skelet />;
  if (p.isError) return <div className="p-4"><XatoQutisi xabar={p.error instanceof Error ? p.error.message : t('Obyekt paketini yuklab bo‘lmadi.')} qayta={() => { void p.refetch(); }} /></div>;
  const hammasi: (IshHolati | 'hammasi')[] = ['hammasi', 'boshlanmagan', 'jarayonda', 'tugagan'];
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="tab-fakt">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        {hammasi.map((h) => <button key={h} type="button" aria-pressed={holat === h} onClick={() => { setHolat(h); setSon(SAHIFA); }} className={`rounded-full border px-3 py-1 text-[13px] ${holat === h ? 'border-accent bg-accent-soft text-accent' : 'border-border text-text-dim hover:bg-surface-2'}`}>{t(HOLAT_NOMI[h])}</button>)}
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setSon(SAHIFA); }} placeholder={t('Ish nomi yoki kodi')} aria-label={t('Ish nomi yoki kodi')} className="min-w-[160px] flex-1 rounded-lg border border-border bg-surface px-3 py-1.5 text-[14px]" />
        {faktYol && <button type="button" data-testid="fakt-kiritish" className={asosiyTugma} onClick={() => ogirOch(faktYol, t('Fakt kiritish'))}>{t('Fakt kiritish')}</button>}
      </div>
      <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
        {royxat.length === 0 && <li className="text-[14px] text-text-dim" data-testid="fakt-bosh">{t('Mos keladigan ish yo‘q.')}</li>}
        {royxat.slice(0, son).map((x) => <IshSatri key={x.id} x={x} />)}
        {royxat.length > son && <li><button type="button" className={tugma} onClick={() => setSon(son + SAHIFA)}>{t('Yana {n} ta', { n: Math.min(SAHIFA, royxat.length - son) })}</button></li>}
      </ul>
    </div>
  );
}

/* ================= Boshqa (eski obyekt tablari: F-2 tayyorlash, Pul, Ombor — mavjud sahifa, tugma bilan) ================= */
export function BoshqaTab({ oid, nk, ogirOch }: { oid: number; nk: NavKontekst; ogirOch: (manzil: string, sarlavha: string) => void }) {
  const plitkalar = useMemo(() => hujjatTugmalari(nk, oid, QOBIQ_REESTR.obyektSahifa.boshqaTugmalari), [nk, oid]);
  return (
    <div className="grid grid-cols-2 gap-2 p-4 lg:grid-cols-3" data-testid="tab-boshqa">
      {plitkalar.map((x) => (
        <button key={x.kod} type="button" data-testid={`boshqa-${x.kod}`} className={`${karta} text-left text-[15px] font-medium hover:bg-surface-2`} onClick={() => ogirOch(x.manzil, t(x.nom))}>{t(x.nom)}</button>
      ))}
    </div>
  );
}

/* ================= Hujjatlar ================= */
export function HujjatlarTab({ kid, oid, nk, ogirOch }: { kid: number; oid: number; nk: NavKontekst; ogirOch: (manzil: string, sarlavha: string) => void }) {
  const aosr = useAosrBelgi(oid);
  const disk = useDisk(kid);
  const tugmalar = useMemo(() => hujjatTugmalari(nk, oid), [nk, oid]);
  const yangila = () => { void aosr.refetch(); void disk.refetch(); };
  const tugmaOl = (kod: string): ReactNode => { const x = tugmalar.find((y) => y.kod === kod); return x ? <button type="button" data-testid={`hujjat-${kod}`} className={tugma} onClick={() => ogirOch(x.manzil, t(x.nom))}>{t('Ochish')}</button> : null; };
  const a = aosr.data;
  return (
    <div className="h-full overflow-y-auto p-4" data-testid="tab-hujjatlar">
      <div className="mb-3 flex justify-end">
        <button type="button" data-testid="hujjat-yangila" className={`${tugma} inline-flex items-center gap-2`} onClick={yangila} disabled={aosr.isFetching || disk.isFetching}><RefreshCw size={14} aria-hidden="true" />{t('Yangilash')}</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <section className={karta} data-testid="hujjat-ijro-karta">
          <h3 className={h3}>{t('Ijro reestri va topshirish')}</h3>
          <p className="mb-3 text-[13px] text-text-dim">{t('Barcha ijro hujjatlari bitta ro‘yxatda: nima bor, nima yetishmaydi.')}</p>
          <button type="button" data-testid="hujjat-ijro" className={tugma} onClick={() => ogirOch(`/admin/maydon?tab=topshirish&obyekt=${oid}`, t('Ijro reestri va topshirish'))}>{t('Ochish')}</button>
        </section>
        <section className={karta} data-testid="hujjat-aosr-karta">
          <h3 className={h3}>{t('AOSR qamrovi')}</h3>
          {aosr.isPending && <p className="text-[14px] text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}
          {aosr.isError && <XatoQutisi xabar={t('AOSR qamrovini o‘qib bo‘lmadi')} qayta={() => { void aosr.refetch(); }} />}
          {a && a.holat === 'bosh' && <p className="text-[14px] text-text-dim" data-testid="aosr-belgi">{t('Natural hajm hali belgilanmagan')}</p>}
          {a && a.holat !== 'bosh' && (
            <p data-testid="aosr-belgi" data-holat={a.holat} className="text-[15px]">
              <span className="font-semibold tabular-nums" data-testid="aosr-son">{a.kesilgan ? '≈ ' : ''}{a.yopilgan} / {a.pozitsiya}</span> {t('pozitsiya yopilgan')}
              {a.yetishmaydi > 0 && <span className="ml-2 rounded-full bg-warn/15 px-2 py-0.5 text-[12px] text-warn">{t('yetishmaydi: {n}', { n: a.yetishmaydi })}</span>}
              {a.ochiqAkt > 0 && <span className="ml-2 text-[12px] text-text-dim">{t('{n} ochiq akt', { n: a.ochiqAkt })}</span>}
            </p>
          )}
          <div className="mt-3">{tugmaOl('aosr')}</div>
        </section>
        <section className={karta} data-testid="hujjat-disk-karta">
          <h3 className={h3}>{t('Disk')}</h3>
          {disk.isPending && <p className="text-[14px] text-text-dim" role="status">{t('Yuklanmoqda…')}</p>}
          {disk.isError && <XatoQutisi xabar={t('Diskni o‘qib bo‘lmadi')} qayta={() => { void disk.refetch(); }} />}
          {disk.data && (
            <div className="text-[14px]" data-testid="disk-xulosa">
              <p>{t('{n} ta papka, {m} ta fayl', { n: disk.data.papkalar.length, m: disk.data.fayllar.length })}</p>
              <p className="text-[12px] text-text-dim">{hmHajm(disk.data.kvota.ishlatilgan)} / {hmHajm(disk.data.kvota.limit)}</p>
              <ul className="mt-2 flex flex-col gap-0.5">{disk.data.fayllar.filter((f) => f.obyekt_id === oid).slice(0, 5).map((f) => <li key={f.id} className="truncate">{f.nom}</li>)}</ul>
            </div>
          )}
          <div className="mt-3">{tugmaOl('disk')}</div>
        </section>
        <section className={karta} data-testid="hujjat-f2-karta"><h3 className={h3}>{t('F-2 reestri')}</h3><p className="mb-3 text-[13px] text-text-dim">{t('Imzolangan aktlar va storno. Tugma bosilganda hisoblanadi.')}</p>{tugmaOl('f2-reestr')}</section>
        <section className={karta} data-testid="hujjat-nakop-karta"><h3 className={h3}>{t('Nakopitelniy')}</h3><p className="mb-3 text-[13px] text-text-dim">{t('Boshidan jami vedomost. Og‘ir hisob — tugma bosilganda, keshdan.')}</p>{tugmaOl('nakopitelniy')}</section>
      </div>
      <RuxsatTsh kid={kid} oid={oid} />
    </div>
  );
}

/**
 * Mexanik ekrani: avval TO navbati (muddati o'tgan tepada) va ochiq ta'mirlar, keyin mashinalar; mashina bosilsa — kartasi.
 * Mashinalar — umumiy park (t2_tr_mashina, reyslar bilan bitta ro'yxat). Muddat serverda hisoblanadi (20270303164100). Pul yo'q. 390 px, 44 px bosish.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Plus, Wrench } from 'lucide-react';
import { t } from '../../i18n/til';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { toast } from '../../umumiy/ui/Toast';
import { useRuxsat } from '../../umumiy/kontekst/useRuxsat';
import { useT2ObyektlarRoyxati } from '../../api/t2-obyektlar-kesh';
import { BepulKorish } from '../../components/f2-hujjat/BepulKorish';
import { toGrafigi } from '../../lib/texnika-tamir/hujjat';
import { parkXulosasi, toNavbati, toxtaganKun, type ParkMashina, type ToHolat } from '../../lib/texnika-tamir/model';
import { MashinaForm, TamirForm } from './TexnikaTamirFormalar';
import { TexnikaTamirKarta } from './TexnikaTamirKarta';
import { TAMIR_SERVIS, TO_HOLAT, korsatkichMatni, kun, mashinaNomi, mezonMatni, tamirXatoMatni, tavsifMatni, type EskiTexnika, type TamirServis } from './texnika-tamir-umumiy';

const HOLATLAR: readonly ToHolat[] = ['otgan', 'yaqin', 'nomalum', 'vaqtida'];
const T = 'fz-btn min-h-[48px] flex-1 justify-center sm:flex-none';

export function TexnikaTamir({ kompaniyaId, kompaniyaNomi, servis = TAMIR_SERVIS }: { kompaniyaId: number; kompaniyaNomi: string | null; servis?: TamirServis }) {
  const yozishMumkin = useRuxsat('machinery.write');
  const { obyektlar } = useT2ObyektlarRoyxati(kompaniyaId);
  const [d, setD] = useState<{ bugun: string; mashinalar: ParkMashina[] } | null>(null); const [xato, setXato] = useState<{ code: string; matn: string } | null>(null);
  const [eski, setEski] = useState<EskiTexnika[]>([]); const [n, setN] = useState(0);
  const [tanlangan, setTanlangan] = useState<number | null>(null); const [filtr, setFiltr] = useState<ToHolat | null>(null); const [qidir, setQidir] = useState('');
  const [oyna, setOyna] = useState<{ tur: 'tamir' } | { tur: 'mashina'; eski: EskiTexnika | null } | null>(null); const [hujjat, setHujjat] = useState<Uint8Array | null>(null);
  useEffect(() => {
    let faol = true;
    void servis.park(kompaniyaId).then((r) => { if (!faol) return; if (r.ok) { setD(r); setXato(null); } else setXato({ code: r.code, matn: tamirXatoMatni(r) }); });
    return () => { faol = false; };
  }, [kompaniyaId, servis, n]);
  useEffect(() => { let faol = true; void servis.eskiRoyxat(kompaniyaId).then((l) => { if (faol) setEski(l); }); return () => { faol = false; }; }, [kompaniyaId, servis]);
  const yangila = useCallback(() => setN((x) => x + 1), []);
  const nomlar = useMemo(() => obyektlar.map((o) => ({ id: o.id, nom: o.nom })), [obyektlar]);
  const park = useMemo(() => d?.mashinalar ?? [], [d]);
  const x = useMemo(() => parkXulosasi(park), [park]);
  const navbat = useMemo(() => toNavbati(park).filter((q) => (filtr ? q.qoida.muddat.holat === filtr : q.qoida.muddat.holat !== 'vaqtida')), [park, filtr]);
  const royxat = useMemo(() => park.filter((m) => !qidir.trim() || qidiruvdaBor(`${m.nomi} ${m.davlat_raqami ?? ''}`, qidir)), [park, qidir]);
  const parkdaYoq = useMemo(() => { const bor = new Set(park.map((m) => m.texnika_id)); return d ? eski.filter((e) => !bor.has(e.id)) : []; }, [d, eski, park]);

  if (xato?.code === 'FUNKSIYA_YOQ') return <p role="status" className="fz-note fz-note--info m-0"><Wrench size={16} aria-hidden="true" />{xato.matn}</p>;
  if (tanlangan != null) return <TexnikaTamirKarta key={tanlangan} kompaniyaId={kompaniyaId} kompaniyaNomi={kompaniyaNomi} mashinaId={tanlangan} park={park} obyektlar={nomlar} yozishMumkin={yozishMumkin} servis={servis} onOrqaga={() => setTanlangan(null)} onOzgardi={yangila} />;
  if (!d) return xato ? <div className="flex flex-col items-start gap-2"><p role="alert" className="m-0 text-[13px] text-danger">{xato.matn}</p><button type="button" className="fz-btn min-h-[44px]" onClick={() => { setXato(null); yangila(); }}>{t('Qayta urinish')}</button></div> : <p className="m-0 text-[13px] text-text-mute" aria-busy="true">{t('Yuklanmoqda…')}</p>;
  const f = { kompaniyaId, servis, bugun: d.bugun, onYop: () => setOyna(null), onYozildi: () => { setOyna(null); toast(t('Yozildi'), 'ok'); yangila(); } };
  const tamirda = park.filter((m) => m.ochiq.length);

  return <section className="flex min-w-0 flex-col gap-3" aria-label={t('TO va ta’mir')}>
    <div className="flex flex-wrap gap-2">
      {yozishMumkin && park.length > 0 && <button type="button" className={`${T} fz-btn--primary`} onClick={() => setOyna({ tur: 'tamir' })}><Wrench size={16} aria-hidden="true" />{t('Nosozlik yozish')}</button>}
      {park.length > 0 && <button type="button" className={T} onClick={() => setHujjat(toGrafigi({ tashkilot: kompaniyaNomi, bugun: d.bugun, mashinalar: park }))}><FileText size={16} aria-hidden="true" />{t('TO grafigi')}</button>}
      {yozishMumkin && <button type="button" className={T} onClick={() => setOyna({ tur: 'mashina', eski: null })}><Plus size={16} aria-hidden="true" />{t('Mashina qo‘shish')}</button>}
    </div>
    {xato && <p role="alert" className="m-0 text-[13px] text-danger">{xato.matn}</p>}

    {tamirda.length > 0 && <><h2 className="m-0 text-[15px] font-semibold">{t('Hozir ta’mirda: {n}', { n: tamirda.length })}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">{tamirda.flatMap((m) => m.ochiq.map((o) => <li key={o.id}><button type="button" onClick={() => setTanlangan(m.id)} className="min-h-[44px] w-full rounded-lg border border-border bg-surface p-3 text-left" data-testid={`ochiq-${o.id}`}>
        <span className="flex flex-wrap items-center gap-2"><b className="min-w-0 break-words text-[14px]">{mashinaNomi(m)}</b>{o.toxtagan_dan ? <span className="fz-stamp fz-stamp--danger">{t('ishlamayapti: {n} kun', { n: toxtaganKun({ ...o, toxtagan_gacha: null }, d.bugun) ?? '—' })}</span> : <span className="fz-stamp fz-stamp--warn">{t('nosozlik bor, ishlayapti')}</span>}</span>
        <span className="block break-words text-[13px]">{tavsifMatni(o)}</span><span className="block text-[12px] text-text-mute">{[kun(o.buzilgan_sana), o.obyekt].filter(Boolean).join(' · ')}</span></button></li>))}</ul></>}

    <h2 className="m-0 text-[15px] font-semibold">{t('TO navbati')}</h2>
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('Holat bo‘yicha')}>{HOLATLAR.map((h) => <button key={h} type="button" aria-pressed={filtr === h} disabled={!x[h] && filtr !== h} onClick={() => setFiltr((v) => (v === h ? null : h))} className={`fz-btn min-h-[44px] ${filtr === h ? 'fz-btn--primary' : ''}`}>{TO_HOLAT[h].nom()}: {x[h]}</button>)}</div>
    {navbat.length ? <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('TO navbati')}>{navbat.map(({ mashina: m, qoida: q }) => <li key={q.id}><button type="button" onClick={() => setTanlangan(m.id)} className="min-h-[44px] w-full rounded-lg border border-border bg-surface p-3 text-left" data-testid={`navbat-${q.id}`}>
      <span className="flex flex-wrap items-center gap-2"><b className="min-w-0 break-words text-[14px]">{q.nom}</b><span className={`fz-stamp ${TO_HOLAT[q.muddat.holat].rang}`}>{TO_HOLAT[q.muddat.holat].nom()}</span></span>
      <span className="block text-[13px]">{mashinaNomi(m)}</span><span className="block text-[12px] text-text-mute">{q.muddat.mezonlar.map(mezonMatni).join(' · ')}</span></button></li>)}</ul>
      : <p className="m-0 text-[13px] text-text-dim" data-testid="navbat-bosh">{filtr ? t('Bu holatda TO yo‘q.') : x.vaqtida ? t('Muddati o‘tgan yoki yaqin TO yo‘q.') : t('Hali TO qoidasi kiritilmagan. Mashinani ochib, qoida qo‘shing.')}</p>}

    <h2 className="m-0 text-[15px] font-semibold">{t('Mashinalar: {n}', { n: park.length })}</h2>
    {x.qoidasiz > 0 && <p className="m-0 text-[13px] text-text-dim">{t('{n} ta mashinada TO qoidasi yo‘q — ularning muddati noma’lum.', { n: x.qoidasiz })}</p>}
    {park.length > 5 && <input type="search" value={qidir} onChange={(e) => setQidir(e.target.value)} placeholder={t('Mashina nomi yoki raqami…')} aria-label={t('Mashina nomi yoki raqami…')} className="min-h-[48px] w-full" />}
    {!park.length && <p className="m-0 rounded-md border border-dashed border-[var(--border-strong)] px-4 py-6 text-center text-[13px] text-text-mute">{t('Parkda mashina yo‘q.')}</p>}
    <ul className="m-0 flex list-none flex-col p-0">{royxat.map((m) => <li key={m.id}><button type="button" onClick={() => setTanlangan(m.id)} className="flex min-h-[48px] w-full flex-wrap items-center gap-x-2 border-b border-border/60 py-2 text-left" data-testid={`mashina-${m.id}`}>
      <span className="min-w-0 break-words text-[14px] font-medium">{mashinaNomi(m)}</span>{m.holat !== 'faol' && <span className={`fz-stamp ${m.holat === 'remontda' ? 'fz-stamp--danger' : ''}`}>{m.holat === 'remontda' ? t('ta’mirda') : t('ishlatilmaydi')}</span>}
      <span className="block w-full text-[12px] text-text-mute">{korsatkichMatni(m)} · {m.qoidalar.length ? t('TO qoidasi: {n}', { n: m.qoidalar.length }) : t('TO qoidasi yo‘q')}</span></button></li>)}</ul>
    {park.length > 0 && !royxat.length && <p className="m-0 text-[13px] text-text-mute">{t('Mos yozuv topilmadi.')}</p>}

    {parkdaYoq.length > 0 && <details className="rounded-lg border border-border p-3 text-[13px]"><summary className="min-h-[44px] cursor-pointer py-2">{t('«Texnika parki» ro‘yxatida bor, TO hisobiga olinmagan: {n}', { n: parkdaYoq.length })}</summary>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">{parkdaYoq.map((e) => <li key={e.id} className="flex min-h-[44px] items-center justify-between gap-2"><span className="min-w-0 break-words">{mashinaNomi(e)}</span>{yozishMumkin && <button type="button" className="fz-btn min-h-[44px] shrink-0" onClick={() => setOyna({ tur: 'mashina', eski: e })}>{t('Qo‘shish')}</button>}</li>)}</ul></details>}

    {oyna?.tur === 'tamir' && <TamirForm {...f} park={park} mashina={null} tamir={null} obyektlar={nomlar} />}
    {oyna?.tur === 'mashina' && <MashinaForm {...f} eski={oyna.eski} />}
    {hujjat && <BepulKorish bytes={hujjat} sarlavha={t('TO grafigi (namuna)')} onClose={() => setHujjat(null)} />}
  </section>;
}

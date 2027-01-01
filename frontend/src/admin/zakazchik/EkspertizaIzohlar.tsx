/**
 * EkspertizaIzohlar.tsx — ekspertiza izohlari: xatdan yoki Exceldan bir yo'la kiritish (saqlashdan oldin jadvalda tekshiriladi), har biriga javob va
 * tuzatilgan varaq, bir nechtasini bitta murojaat bilan boshqa kompaniyaga berish. Ijrochi javobi murojaatdan o'qiladi va o'zi yakuniy javob bo'lib qolmaydi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { DateText, StatusBadge } from '../../umumiy/ui/tizim';
import { yangiOperationId } from '../../api/supabase';
import type { Aloqa } from '../../api/t2-tomon';
import { chizmalarOl } from '../../api/t2-loyihachi';
import { ekspertizaIzohAmali, type EkspertizaIzoh, type EkspertizaTafsilot, type IzohSaqla, type Yangila } from '../../api/t2-hujjat-aylanish';
import { izohlarniAjrat, qoralamaXatolari, type IzohQoralama } from '../../lib/hujjat-aylanish/ekspertiza';
import { bugunToshkent } from '../../lib/aosr-sana';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';

/* ───────────── Kiritish ───────────── */
export function IzohKiritish({ boshlangich, qaytganlar, raundi, band, saqla }: {
  boshlangich: string; qaytganlar: readonly EkspertizaIzoh[]; raundi: number; band: boolean; saqla: IzohSaqla;
}) {
  const [matn, setMatn] = useState(boshlangich);
  const [q, setQ] = useState<IzohQoralama[]>([]);
  const [tashlandi, setTashlandi] = useState<string[]>([]);
  const [sana, setSana] = useState(bugunToshkent());
  const [muddat, setMuddat] = useState('');
  const [qaytdi, setQaytdi] = useState<ReadonlySet<number>>(new Set());
  const xatolar = useMemo(() => qoralamaXatolari(q), [q]);
  const ajrat = () => {
    const r = izohlarniAjrat(matn);
    if (!r.izohlar.length) { toast(t('Matndan izoh topilmadi'), 'danger'); return; }
    setQ(r.izohlar); setTashlandi(r.tashlandi);
  };
  const ol = (n: number, p: Partial<IzohQoralama>) => setQ((x) => x.map((i, k) => (k === n ? { ...i, ...p } : i)));
  return (
    <div className="space-y-2" data-testid="ekspertiza-izoh-kiritish">
      <label className="block text-xs text-text-dim">{t('Izohlar matni: xatdan yoki Exceldan nusxalab qo‘ying')}
        <textarea className={`${inp} mt-1 block h-32 w-full`} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={'1. …\n2. …'} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={q.length ? tugma : tugmaAsosiy} disabled={!matn.trim()} onClick={ajrat}>{t('Izohlarga ajratish')}</button>
        <button type="button" className={tugma} onClick={() => setQ((x) => [...x, { raqam: '', bolim: x.at(-1)?.bolim ?? '', matn: '', varaq: '' }])}>{t('Qo‘lda qo‘shish')}</button></div>
      {tashlandi.length > 0 && <p className="text-xs text-warn">{t('Izoh deb olinmagan satrlar')}: {tashlandi.slice(0, 5).join(' / ')}{tashlandi.length > 5 ? ` (+${tashlandi.length - 5})` : ''}</p>}
      {q.length > 0 && <ul className="space-y-2" aria-label={t('Kiritiladigan izohlar')}>{q.map((i, n) => (
        <li key={n} className={`grid grid-cols-[3.5rem_1fr_1fr_auto] gap-1 rounded border p-2 sm:grid-cols-[4rem_8rem_1fr_7rem_auto] ${xatolar.has(n) ? 'border-danger' : 'border-border'}`}>
          <input aria-label={t('Raqam')} placeholder={t('Raqam')} className={`${inp} min-w-0`} maxLength={20} value={i.raqam} onChange={(e) => ol(n, { raqam: e.target.value })} />
          <input aria-label={t('Bo‘lim')} className={`${inp} min-w-0`} maxLength={80} placeholder={t('Bo‘lim')} value={i.bolim} onChange={(e) => ol(n, { bolim: e.target.value })} />
          <textarea aria-label={t('Izoh matni')} className={`${inp} order-last col-span-4 max-h-60 min-h-9 [field-sizing:content] sm:order-none sm:col-span-1`} rows={Math.min(8, Math.ceil(i.matn.length / 38) || 1)} maxLength={4000} value={i.matn} onChange={(e) => ol(n, { matn: e.target.value })} />
          <input aria-label={t('Varaq')} className={`${inp} min-w-0`} maxLength={120} placeholder={t('Varaq')} value={i.varaq} onChange={(e) => ol(n, { varaq: e.target.value })} />
          <button type="button" className={tugma} aria-label={t('Olib tashlash')} onClick={() => setQ((x) => x.filter((_, k) => k !== n))}><X size={13} aria-hidden="true" /></button>
          {xatolar.has(n) && <span className="order-last col-span-4 text-xs text-danger sm:col-span-5">{t(xatolar.get(n)!)}</span>}
        </li>))}</ul>}
      {qaytganlar.length > 0 && <fieldset className="rounded border border-border p-2 text-xs"><legend className="px-1 text-text-dim">{t('Javobi qabul qilinmagan eski izohlar (belgilansa, yana ochiladi)')}</legend>
        <div className="max-h-40 space-y-1 overflow-auto">{qaytganlar.map((x) => (
          <label key={x.id} className="flex items-start gap-2"><input type="checkbox" checked={qaytdi.has(x.id)} onChange={(e) => setQaytdi((s) => { const y = new Set(s); if (e.target.checked) y.add(x.id); else y.delete(x.id); return y; })} />
            <span>{x.raqam}{x.bolim ? ` (${x.bolim})` : ''}. {x.matn.slice(0, 120)}</span></label>))}</div></fieldset>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-text-dim">{t('Izoh kelgan sana')}<input type="date" className={`${inp} mt-1 block`} max={bugunToshkent()} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Javob berish muddati')}<input type="date" className={`${inp} mt-1 block`} min={sana} value={muddat} onChange={(e) => setMuddat(e.target.value)} /></label>
        <button type="button" className={tugmaAsosiy} disabled={band || !sana || xatolar.size > 0 || q.length > 300 || q.length + qaytdi.size === 0}
          onClick={() => void saqla({ sana, muddat: muddat || null, izohlar: q, qaytgan_idlar: [...qaytdi] }).then((ok) => { if (ok) { setQ([]); setMatn(''); setTashlandi([]); setQaytdi(new Set()); } })}>
          {t('{n} ta izohni {r}-raundga yozish', { n: q.length + qaytdi.size, r: raundi || 1 })}</button>
      </div>
    </div>
  );
}

/* ───────────── Javob ───────────── */
type VaraqTanlovi = { id: number; matn: string };
function JavobYozish({ kompaniyaId, ekspertizaId, x, varaqlar, tayyor, yop }: { kompaniyaId: number; ekspertizaId: number; x: EkspertizaIzoh; varaqlar: VaraqTanlovi[]; tayyor: Yangila; yop: () => void }) {
  const [javob, setJavob] = useState(x.javob ?? '');
  const [revizyaId, setRevizyaId] = useState<number | null>(x.revizya?.id ?? null);
  const [varaq, setVaraq] = useState(x.varaq ?? '');
  const [band, setBand] = useState(false);
  // Bog'langan revizya ro'yxatda bo'lmasa (eskirgan yoki ro'yxat olinmagan) — tanlov uni yo'qotib qo'ymasin.
  const royxat = x.revizya && !varaqlar.some((v) => v.id === x.revizya!.id) ? [{ id: x.revizya.id, matn: `${x.revizya.varaq} rev. ${x.revizya.revizya}` }, ...varaqlar] : varaqlar;
  const saqla = async () => {
    setBand(true);
    const r = await ekspertizaIzohAmali(kompaniyaId, ekspertizaId, 'javob', { izoh_id: x.id, versiya: x.versiya, javob, revizya_id: revizyaId, varaq });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Javob yozildi'), 'ok'); await tayyor(); yop();
  };
  return (
    <div className="mt-2 space-y-2">
      {x.murojaat?.javob_matn && x.murojaat.javob_matn !== javob && <button type="button" className={tugma} onClick={() => setJavob(x.murojaat!.javob_matn!)}>{t('Ijrochi javobini ko‘chirish')}</button>}
      <textarea aria-label={t('Javob matni')} className={`${inp} block h-20 w-full`} maxLength={4000} value={javob} onChange={(e) => setJavob(e.target.value)} />
      <div className="flex flex-wrap items-end gap-2">
        {royxat.length > 0 && <label className="text-xs text-text-dim">{t('Tuzatilgan varaq')}
          <select className={`${inp} mt-1 block`} value={revizyaId ?? ''} onChange={(e) => setRevizyaId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— varaqsiz —')}</option>{royxat.map((v) => <option key={v.id} value={v.id}>{v.matn}</option>)}</select></label>}
        <label className="text-xs text-text-dim">{t('Varaq')}<input className={`${inp} mt-1 block`} maxLength={120} value={varaq} onChange={(e) => setVaraq(e.target.value)} /></label>
        <button type="button" className={tugmaAsosiy} disabled={band || javob.trim().length < 2} onClick={() => void saqla()}>{t('Javobni saqlash')}</button>
        <button type="button" className={tugma} onClick={yop}>{t('Yopish')}</button></div>
    </div>
  );
}

/* ───────────── Ro'yxat ───────────── */
const HOLAT = { ochiq: ['late', 'Javob yo‘q'], javob: ['progress', 'Javob yozildi'], yopildi: ['done', 'Yopildi'] } as const;
type Filtr = 'hammasi' | 'ochiq' | 'javob' | 'yopildi';

export function EkspertizaIzohlar({ kompaniyaId, d, aloqalar, yangila }: { kompaniyaId: number; d: EkspertizaTafsilot; aloqalar: Aloqa[]; yangila: Yangila }) {
  const e = d.ekspertiza;
  const [filtr, setFiltr] = useState<Filtr>('hammasi');
  const [ochiqId, setOchiqId] = useState<number | null>(null);
  const [belgi, setBelgi] = useState<ReadonlySet<number>>(new Set());
  const [aloqaId, setAloqaId] = useState<number | ''>('');
  const [muddat, setMuddat] = useState('');
  const [band, setBand] = useState(false);
  const [varaqlar, setVaraqlar] = useState<VaraqTanlovi[]>([]);
  const op = useRef(yangiOperationId());
  useEffect(() => {
    let bekor = false;
    // Varaq ro'yxati qo'shimcha: olinmasa (ruxsat yo'q) javob varaq belgisi bilan yozilaveradi.
    chizmalarOl(kompaniyaId, e.obyekt_id).then((r) => {
      if (bekor || !r.ok) return;
      setVaraqlar(r.natija.toplamlar.flatMap((x) => x.revizyalar.filter((v) => v.holat !== 'bekor').sort((a, b) => b.revizya - a.revizya)
        .map((v) => ({ id: v.id, matn: `${x.marka}-${x.varaq} rev. ${v.revizya}${v.holat === 'qoralama' ? ` (${t('qoralama')})` : ''}` }))));
    }).catch(() => { /* yuqoridagi izoh */ });
    return () => { bekor = true; };
  }, [kompaniyaId, e.obyekt_id]);
  const korinadi = d.izohlar.filter((x) => filtr === 'hammasi' || x.holat === filtr);
  const yopiq = e.holat === 'ijobiy' || e.holat === 'bekor';
  const berilishi = (x: EkspertizaIzoh) => x.holat === 'ochiq' && !x.murojaat;
  const faol = aloqalar.filter((a) => a.holat === 'faol' && a.qarshi_kompaniya_id !== e.tashkilot_kompaniya_id);
  const tanlangan = d.izohlar.filter((x) => belgi.has(x.id) && berilishi(x));
  const amal = async (harakat: 'yopish' | 'bekor', x: EkspertizaIzoh) => {
    if (harakat === 'bekor' && !(await tasdiqSora({ matn: t('{n}-izoh olib tashlansinmi?', { n: x.raqam }), xavfli: true }))) return;
    setBand(true);
    const r = await ekspertizaIzohAmali(kompaniyaId, e.id, harakat, { izoh_id: x.id, versiya: x.versiya });
    setBand(false);
    if (!r.ok) toast(r.error, 'danger');
    await yangila();
  };
  const ber = async () => {
    const a = faol.find((y) => y.id === aloqaId); if (!a) return;
    if (!(await tasdiqSora({ matn: t('{n} ta izoh {k} kompaniyasiga yuborilsinmi?', { n: tanlangan.length, k: a.qarshi_nom }) }))) return;
    setBand(true);
    const r = await ekspertizaIzohAmali(kompaniyaId, e.id, 'berish', { izoh_idlar: tanlangan.map((x) => x.id), aloqa_id: a.id, muddat: muddat || null, operation_id: op.current });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    op.current = yangiOperationId();
    setBelgi(new Set()); toast(t('Izohlar yuborildi'), 'ok'); await yangila();
  };
  const sanoq = (f: Filtr) => (f === 'hammasi' ? d.izohlar.length : d.izohlar.filter((x) => x.holat === f).length);
  return (
    <section className="space-y-2" aria-label={t('Ekspertiza izohlari')}>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Ko‘rsatish')}>{(['hammasi', 'ochiq', 'javob', 'yopildi'] as const).map((f) => (
        <button key={f} type="button" aria-pressed={filtr === f} className={filtr === f ? tugmaAsosiy : tugma} onClick={() => setFiltr(f)}>{f === 'hammasi' ? t('Hammasi') : t(HOLAT[f][1])} ({sanoq(f)})</button>))}</div>
      {tanlangan.length > 0 && <div className="flex flex-wrap items-end gap-2 rounded border border-accent p-2" data-testid="ekspertiza-berish">
        <label className="text-xs text-text-dim">{t('{n} ta izohni kimga berish', { n: tanlangan.length })}
          <select className={`${inp} mt-1 block`} value={aloqaId} onChange={(x) => setAloqaId(x.target.value ? Number(x.target.value) : '')}><option value="">{t('— tanlang —')}</option>{faol.map((a) => <option key={a.id} value={a.id}>{a.qarshi_nom}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('Javob muddati')}<input type="date" className={`${inp} mt-1 block`} min={bugunToshkent()} value={muddat} onChange={(x) => setMuddat(x.target.value)} /></label>
        <button type="button" className={tugmaAsosiy} disabled={band || aloqaId === ''} onClick={() => void ber()}>{t('Yuborish')}</button></div>}
      <ul className="space-y-2">{korinadi.map((x) => (
        <li key={x.id} className="rounded border border-border p-3 text-sm" data-testid={`izoh-${x.id}`}>
          <div className="flex flex-wrap items-start gap-2">
            {!yopiq && faol.length > 0 && berilishi(x) && <input type="checkbox" className="mt-1" aria-label={t('{n}-izohni belgilash', { n: x.raqam })} checked={belgi.has(x.id)}
              onChange={(v) => setBelgi((s) => { const y = new Set(s); if (v.target.checked) y.add(x.id); else y.delete(x.id); return y; })} />}
            <p className="min-w-0 flex-1 whitespace-pre-wrap"><b>{x.raqam}{x.bolim ? ` · ${x.bolim}` : ''}</b> {x.matn}</p>
            <StatusBadge tone={HOLAT[x.holat][0]}>{t(HOLAT[x.holat][1])}</StatusBadge></div>
          <p className="mt-1 text-xs text-text-dim">{[`${t('raund')} ${x.raund}`, x.varaq && `${t('Varaq')}: ${x.varaq}`, x.qaytgan > 0 && t('{n} marta qaytgan', { n: x.qaytgan })].filter(Boolean).join(' · ')}</p>
          {x.murojaat && <p className={`mt-1 text-xs ${x.murojaat.kechikkan ? 'text-danger' : ''}`}><Link className="text-accent underline" to={`/admin/murojaatlar?id=${x.murojaat.id}&yonalish=mendan`}>{x.murojaat.kompaniya_nom ?? t('Murojaat')}</Link>: {x.murojaat.javob_matn
            ? <span className="whitespace-pre-wrap">{x.murojaat.javob_matn}</span> : <>{t('javob kutilmoqda')}{x.murojaat.muddat && <> · <DateText value={x.murojaat.muddat} /></>}</>}</p>}
          {x.javob && ochiqId !== x.id && <p className="mt-1 whitespace-pre-wrap rounded bg-surface-2 px-2 py-1"><b>{t('Javob')}:</b> {x.javob}{x.revizya && <> · <Link className="text-accent underline" to={`/admin/chizmalar?varaq=${encodeURIComponent(x.revizya.varaq)}`}>{x.revizya.varaq} rev. {x.revizya.revizya}</Link></>}</p>}
          {x.eski_javoblar.length > 0 && <details className="mt-1 text-xs"><summary className="cursor-pointer text-text-dim">{t('Oldingi javoblar')}</summary><ul className="mt-1 space-y-1">{x.eski_javoblar.map((y, n) => <li key={n} className="whitespace-pre-wrap">{n + 1}. {y.javob}</li>)}</ul></details>}
          {ochiqId === x.id ? <JavobYozish kompaniyaId={kompaniyaId} ekspertizaId={e.id} x={x} varaqlar={varaqlar} tayyor={yangila} yop={() => setOchiqId(null)} />
            : !yopiq && x.holat !== 'yopildi' && <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={tugma} onClick={() => setOchiqId(x.id)}>{x.javob ? t('Javobni tahrirlash') : t('Javob yozish')}</button>
              {x.holat === 'javob' && <button type="button" className={tugma} disabled={band} onClick={() => void amal('yopish', x)}>{t('Ekspertiza qabul qildi')}</button>}
              {berilishi(x) && x.qaytgan === 0 && <button type="button" className={tugma} disabled={band} onClick={() => void amal('bekor', x)}>{t('Olib tashlash')}</button>}</div>}
        </li>))}</ul>
      {!korinadi.length && <p className="text-sm text-text-dim">{t('Bu bo‘limda izoh yo‘q.')}</p>}
    </section>
  );
}

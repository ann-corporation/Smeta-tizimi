/**
 * «Darvoza» — rahbar, prorab, omborchi va logist ko'rinishi: bir jumla xulosa, kun tasmasi, kim ichkarida, propusklar va lenta.
 * Yozuvni faqat qorovul qo'shadi; bu yerdan propusk beriladi/bekor qilinadi, qorovul obyektga biriktiriladi va aylanib chiqish vaqti belgilanadi.
 */
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, KeyRound, ShieldCheck } from 'lucide-react';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { aylanmaSozla, darvozaXato, propuskBekor, propuskBer, qorovulBiriktir } from '../../api/t2-darvoza';
import { yangiOperationId } from '../../api/supabase';
import { ModalOyna } from '../../components/pto-workspace/ModalOyna';
import { Sahifa } from '../../umumiy/ui/Sahifa';
import { toast } from '../../umumiy/ui/Toast';
import { aylanmaDavomi, aylanmaJumlasi, daqiqaMatni, kunSiljit, kunXulosasi, obyektXulosasi, SUKUT_AYLANMA } from '../../lib/darvoza/mantiq';
import type { AylanmaSozlama, DarvozaHolat } from '../../lib/darvoza/tur';
import { t } from '../../i18n/til';
import DarvozaUyi from './DarvozaUyi';
import { Blok, IchkaridaRasmi, Katta, KunTasmasi, Lenta } from './qismlar';
import { useDarvoza, type Amal, type Javob } from './useDarvoza';

const kunMatni = (k: string) => k.split('-').reverse().join('.');

export default function DarvozaSahifa() {
  const k = useKompaniya();
  return !k.superadmin && k.joriy?.rol === 'qorovul' ? <DarvozaUyi /> : <Kuzatuv />;
}

function Kuzatuv() {
  const k = useKompaniya();
  const kid = k.globalRejim ? null : (k.joriy?.id ?? null); const uid = k.foydalanuvchi?.id ?? null;
  const [params, setParams] = useSearchParams();
  const xom = Number(params.get('obyekt')); const obyektId = Number.isSafeInteger(xom) && xom > 0 ? xom : null;
  const [kun, setKun] = useState<string | null>(null);
  const uy = useDarvoza(kid, uid, null); const d = useDarvoza(kid, uid, obyektId, kun);
  const [propusk, setPropusk] = useState(false); const [aylanma, setAylanma] = useState(false);
  const h = obyektId != null ? d.holat : uy.holat; const manba = obyektId != null ? d : uy;
  const tanla = (id: number | null) => { setKun(null); setParams((p) => { const n = new URLSearchParams(p); if (id == null) n.delete('obyekt'); else n.set('obyekt', String(id)); return n; }, { replace: true }); };

  return (
    <Sahifa sarlavha="Darvoza" tavsif="Kim kirdi, nima chiqdi, tunda kim aylandi.">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pt-1" data-testid="darvoza-sahifa">
        {kid == null && <p className="text-text-dim">{t('Avval kompaniyani tanlang.')}</p>}
        {/* Obyekt tanlagich qobiqning o'zida bor: bu yerda ikkinchisi chizilmaydi, faqat ro'yxatga qaytish. */}
        {obyektId != null && <button type="button" onClick={() => tanla(null)} className="flex min-h-[44px] items-center gap-1 self-start text-[14px] font-semibold text-[var(--accent-text)]"><ChevronLeft size={18} aria-hidden="true" />{t('Barcha obyektlar')}</button>}
        {manba.xato && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--warn-soft)] p-3 text-[14px] text-text"><span>{manba.xato === 'SERVER_YANGILANMAGAN' ? t('Darvoza bo‘limi serverda hali yoqilmagan. Yoqilgach shu yerda ochiladi.') : t(darvozaXato(manba.xato))}</span><button type="button" className="fz-btn" onClick={() => void manba.yangila()}>{t('Qayta urinish')}</button></div>}
        {manba.yuklanmoqda && !h && <div role="status" aria-busy="true" aria-label={t('Yuklanmoqda…')} className="flex flex-col gap-3"><div className="skel h-16 rounded-[var(--radius-md)]" /><div className="skel h-40 rounded-[var(--radius-md)]" /></div>}
        {obyektId == null && uy.royxat && (uy.royxat.length === 0 ? <p className="text-text-dim">{t('Sizga ochiq obyekt yo‘q.')}</p>
          : <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2" data-testid="darvoza-royxat">{uy.royxat.map((o) => { const x = obyektXulosasi(o, t); return (
            <li key={o.id}><button type="button" onClick={() => tanla(o.id)} className={`flex min-h-[72px] w-full items-center gap-3 rounded-[var(--radius-md)] border px-3 text-left ${x.ogir ? 'border-transparent bg-[var(--danger-soft)]' : 'border-border bg-surface hover:border-accent'}`}>
              {x.ogir ? <AlertTriangle size={24} className="shrink-0 text-danger" aria-hidden="true" /> : <ShieldCheck size={24} className="shrink-0 text-[var(--accent-text)]" aria-hidden="true" />}
              <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold text-text">{o.nom}</span><span className="block text-[13px] text-text-dim">{x.matn}</span></span><ChevronRight size={18} className="shrink-0 text-text-mute" aria-hidden="true" /></button></li>); })}</ul>)}
        {h && kid != null && <Obyekt h={h} kid={kid} yangila={manba.yangila} kunTanla={(q) => { if (obyektId == null) tanla(h.obyekt.id); setKun(q); }} propuskOch={() => setPropusk(true)} aylanmaOch={() => setAylanma(true)} />}
        {propusk && h && kid != null && <PropuskOynasi kid={kid} obyektId={h.obyekt.id} yop={() => setPropusk(false)} tayyor={() => { setPropusk(false); void manba.yangila(); }} />}
        {aylanma && h && kid != null && <AylanmaOynasi kid={kid} obyektId={h.obyekt.id} hozirgi={h.aylanma ?? SUKUT_AYLANMA} yop={() => setAylanma(false)} tayyor={() => { setAylanma(false); void manba.yangila(); }} />}
      </div>
    </Sahifa>
  );
}

function Obyekt({ h, kid, yangila, kunTanla, propuskOch, aylanmaOch }: { h: DarvozaHolat; kid: number; yangila: Amal; kunTanla: (k: string | null) => void; propuskOch: () => void; aylanmaOch: () => void }) {
  const x = kunXulosasi(h, t); const bugunmi = h.kun === h.bugun;
  const bajar = async (p: Javob, ok: string) => { const r = await p; if (r.ok) { toast(ok, 'ok'); await yangila(); } else toast(t(darvozaXato(r.code ?? '')), 'danger'); };
  return <>
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="m-0 min-w-0 flex-1 text-[18px] font-bold text-text">{h.obyekt.nom}<span className="block text-[13px] font-normal text-text-dim">{[h.obyekt.loyiha, h.obyekt.shartnoma].filter(Boolean).join(' · ')}</span></h2>
      <div className="flex items-center gap-1" role="group" aria-label={t('Kun')}>
        <button type="button" aria-label={t('Oldingi kun')} onClick={() => kunTanla(kunSiljit(h.kun, -1))} className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] border border-border bg-surface"><ChevronLeft size={18} /></button>
        <span className="min-w-24 text-center text-[14px] font-semibold text-text">{bugunmi ? t('Bugun') : kunMatni(h.kun)}</span>
        <button type="button" aria-label={t('Keyingi kun')} disabled={bugunmi} onClick={() => { const n = kunSiljit(h.kun, 1); kunTanla(n >= h.bugun ? null : n); }} className="grid h-11 w-11 place-items-center rounded-[var(--radius-md)] border border-border bg-surface disabled:opacity-40"><ChevronRight size={18} /></button>
      </div>
    </div>
    <div data-testid="darvoza-xulosa" className={`flex items-center gap-3 rounded-[var(--radius-md)] p-4 text-[17px] font-semibold text-text ${x.ogir ? 'bg-[var(--danger-soft)]' : 'bg-[var(--ok-soft)]'}`}>
      {x.ogir ? <AlertTriangle size={26} className="shrink-0 text-danger" aria-hidden="true" /> : <CheckCircle2 size={26} className="shrink-0 text-ok" aria-hidden="true" />}{x.matn}</div>
    <KunTasmasi yozuvlar={h.yozuvlar} />
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="flex flex-col gap-5">
        <Blok nom={t('Hozir ichkarida')}><IchkaridaRasmi royxat={h.ichkarida} /></Blok>
        <Blok nom={t('Propusklar')} yon={h.huquq.ruxsat ? <button type="button" className="fz-btn" onClick={propuskOch}><KeyRound size={14} aria-hidden="true" />{t('Propusk berish')}</button> : undefined}>
          {h.chiqish.length + h.kutilayotgan.filter((q) => q.manbaTur === 'ruxsat').length === 0 && <p className="m-0 text-[14px] text-text-dim">{t('Ochiq propusk yo‘q. Propusksiz material darvozada to‘xtatiladi.')}</p>}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {[...h.chiqish.map((c) => ({ id: c.manbaId, ruxsat: c.manbaTur === 'ruxsat', nom: t('Chiqadi: {nom}', { nom: c.nom ?? '' }), izoh: [c.kim, c.raqam].filter(Boolean).join(' · ') })),
              ...h.kutilayotgan.filter((q) => q.manbaTur === 'ruxsat').map((q) => ({ id: q.manbaId, ruxsat: true, nom: t('Kiradi: {nom}', { nom: q.qayerdan ?? q.raqam ?? q.nom ?? '' }), izoh: q.qayerdan ? q.nom ?? '' : '' }))].map((q) => (
              <li key={`${q.ruxsat}:${q.id}`} className="flex min-h-12 items-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2"><span className="min-w-0 flex-1 text-[15px] text-text">{q.nom}{q.izoh && <span className="block text-[13px] text-text-dim">{q.izoh}</span>}</span>
                {h.huquq.ruxsat && q.ruxsat && <button type="button" className="fz-btn fz-btn--ghost" onClick={() => void bajar(propuskBekor(kid, h.obyekt.id, q.id), t('Propusk bekor qilindi'))}>{t('Bekor')}</button>}</li>))}
          </ul>
        </Blok>
        {/* Server sozlamani bilmasa (eski baza) — blok yo'q: avvalgi qoida o'zgarishsiz ishlaydi. */}
        {h.aylanma && <Blok nom={t('Aylanib chiqish')} yon={h.huquq.biriktir ? <button type="button" className="fz-btn" onClick={aylanmaOch}>{t('O‘zgartirish')}</button> : undefined}>
          <p data-testid="aylanma-jumla" className="m-0 text-[15px] text-text">{aylanmaJumlasi(h.aylanma, t)}{h.aylanma.kim && <span className="block text-[13px] text-text-dim">{t('belgilagan: {kim}', { kim: h.aylanma.kim })}</span>}</p></Blok>}
        {h.qorovullar && <Blok nom={t('Qorovullar')}>
          {h.qorovullar.length === 0 && <p className="m-0 text-[14px] text-text-dim">{t('Kompaniyada qorovul yo‘q. «Kompaniya» sahifasidan «Qorovul» roli bilan taklif yuboring.')}</p>}
          <ul className="m-0 flex list-none flex-col gap-1 p-0">{h.qorovullar.map((q) => (
            <li key={q.id}><label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-3 text-[15px] text-text"><input type="checkbox" className="h-5 w-5" checked={q.bor} onChange={(e) => void bajar(qorovulBiriktir(kid, h.obyekt.id, q.id, e.target.checked), e.target.checked ? t('Biriktirildi') : t('Olib qo‘yildi'))} />{q.ism ?? t('Noma‘lum')}<span className="ml-auto text-[13px] text-text-dim">{q.bor ? t('shu yerda') : ''}</span></label></li>))}</ul></Blok>}
      </div>
      <Blok nom={t('Kun davomida')}><Lenta yozuvlar={h.yozuvlar} kompaniyaId={kid} kimBilan /></Blok>
    </div>
  </>;
}

function PropuskOynasi({ kid, obyektId, yop, tayyor }: { kid: number; obyektId: number; yop: () => void; tayyor: () => void }) {
  const [tur, setTur] = useState<'material' | 'mehmon' | 'mashina'>('material');
  const [matn, setMatn] = useState(''); const [ism, setIsm] = useState(''); const [raqam, setRaqam] = useState('');
  const [op] = useState(yangiOperationId); const [band, setBand] = useState(false); const [xato, setXato] = useState('');
  const toliq = matn.trim().length >= 2 && (tur !== 'mehmon' || ism.trim().length >= 2) && (tur !== 'mashina' || raqam.trim().length >= 3);
  const ber = async () => {
    setBand(true); setXato('');
    const r = await propuskBer(kid, obyektId, { tur, matn: matn.trim(), ...(ism.trim() ? { ism: ism.trim() } : {}), ...(raqam.trim() ? { raqam: raqam.trim() } : {}) }, op);
    setBand(false);
    if (r.ok) { toast(t('Propusk berildi: qorovul ekranida ko‘rindi'), 'ok'); tayyor(); } else setXato(t(darvozaXato(r.code)));
  };
  const maydon = 'input h-12 w-full px-3 text-[16px] text-text';
  return <ModalOyna sarlavha="Propusk berish" yop={yop} kenglik={460}><form className="flex flex-col gap-3" data-testid="propusk-shakl" onSubmit={(e) => { e.preventDefault(); if (toliq && !band) void ber(); }}>
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Nima uchun')}>{([['material', 'Material chiqadi'], ['mehmon', 'Mehmon keladi'], ['mashina', 'Mashina keladi']] as const).map(([q, n]) => (
      <button key={q} type="button" role="radio" aria-checked={tur === q} onClick={() => setTur(q)} className={`min-h-12 rounded-[var(--radius-md)] border px-2 text-[14px] ${tur === q ? 'border-accent bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]' : 'border-border bg-surface text-text'}`}>{t(n)}</button>))}</div>
    <label className="flex flex-col gap-1 text-[13px] text-text-dim">{tur === 'material' ? t('Nima va qancha') : t('Nima uchun')}<input className={maydon} value={matn} onChange={(e) => setMatn(e.target.value)} placeholder={tur === 'material' ? t('masalan: 20 qop sement') : t('masalan: lift o‘rnatish')} /></label>
    <label className="flex flex-col gap-1 text-[13px] text-text-dim">{tur === 'mehmon' ? t('Ismi') : t('Kim olib ketadi (ixtiyoriy)')}<input className={maydon} value={ism} onChange={(e) => setIsm(e.target.value)} /></label>
    {tur !== 'mehmon' && <label className="flex flex-col gap-1 text-[13px] text-text-dim">{tur === 'mashina' ? t('Mashina raqami') : t('Mashina raqami (ixtiyoriy)')}<input className={maydon} value={raqam} onChange={(e) => setRaqam(e.target.value)} autoCapitalize="characters" /></label>}
    <p className="m-0 text-[13px] text-text-dim">{t('Propusk bugun ishlaydi va bir marta ishlatiladi.')}</p>
    {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}
    <Katta asosiy type="submit" disabled={!toliq || band}>{t('Berish')}</Katta></form></ModalOyna>;
}

const ORALIQLAR = [30, 60, 90, 120, 180, 240, 360];
const daqiqaga = (m: string): number | null => { const x = /^(\d{2}):(\d{2})/.exec(m); return x ? Number(x[1]) * 60 + Number(x[2]) : null; };

/** Qorovul bu obyektda qachon va necha soatda bir aylanadi. Sozlama qorovul telefoniga ro'yxat bilan birga boradi (internetsiz ham ishlaydi). */
function AylanmaOynasi({ kid, obyektId, hozirgi, yop, tayyor }: { kid: number; obyektId: number; hozirgi: AylanmaSozlama; yop: () => void; tayyor: () => void }) {
  const [faol, setFaol] = useState(hozirgi.faol);
  const [boshi, setBoshi] = useState(daqiqaMatni(hozirgi.boshi)); const [oxiri, setOxiri] = useState(daqiqaMatni(hozirgi.oxiri)); const [oraliq, setOraliq] = useState(hozirgi.oraliq);
  /* Bir xil sozlama qayta yuborilsa — bitta yozuv; o'zgartirilsa — yangi so'rov (javobi yo'qolgan eskisi «saqlandi» bo'lib ko'rinmasin). */
  const op = useRef({ yuk: '', id: '' }); const [band, setBand] = useState(false); const [xato, setXato] = useState('');
  const a = daqiqaga(boshi); const b = daqiqaga(oxiri);
  const s: AylanmaSozlama | null = a != null && b != null ? { faol, boshi: a, oxiri: b, oraliq } : null;
  const uzun = s != null && s.oraliq > aylanmaDavomi(s); const toliq = !faol || (s != null && !uzun);
  const saqla = async () => {
    setBand(true); setXato('');
    const d = faol && s ? s : { faol, boshi: hozirgi.boshi, oxiri: hozirgi.oxiri, oraliq: hozirgi.oraliq }; const yuk = JSON.stringify(d);
    if (op.current.yuk !== yuk) op.current = { yuk, id: yangiOperationId() };
    const r = await aylanmaSozla(kid, obyektId, d, op.current.id);
    setBand(false);
    if (r.ok) { toast(t('Saqlandi: qorovul ekranida o‘zgaradi'), 'ok'); tayyor(); } else setXato(t(darvozaXato(r.code)));
  };
  const maydon = 'input h-12 w-full px-3 text-[18px] text-text';
  return <ModalOyna sarlavha="Aylanib chiqish" yop={yop} kenglik={460}><form className="flex flex-col gap-3" data-testid="aylanma-shakl" onSubmit={(e) => { e.preventDefault(); if (toliq && !band) void saqla(); }}>
    <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[16px] text-text"><input type="checkbox" className="h-5 w-5" checked={faol} onChange={(e) => setFaol(e.target.checked)} />{t('Qorovul hududni aylanib chiqadi')}</label>
    {faol && <>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-[13px] text-text-dim">{t('Boshlanishi')}<input type="time" className={maydon} value={boshi} onChange={(e) => setBoshi(e.target.value)} /></label>
        <label className="flex flex-col gap-1 text-[13px] text-text-dim">{t('Tugashi')}<input type="time" className={maydon} value={oxiri} onChange={(e) => setOxiri(e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-1 text-[13px] text-text-dim">{t('Qancha vaqtda bir marta')}<select className={maydon} value={oraliq} onChange={(e) => setOraliq(Number(e.target.value))}>
        {[...new Set([...ORALIQLAR, hozirgi.oraliq])].sort((x, y) => x - y).map((x) => <option key={x} value={x}>{x % 60 === 0 ? t('{n} soat', { n: x / 60 }) : t('{n} daqiqa', { n: x })}</option>)}</select></label>
      {s && !uzun && <p role="status" className="m-0 rounded-[var(--radius-md)] bg-surface-2 p-3 text-[15px] text-text">{aylanmaJumlasi(s, t)}<span className="block text-[13px] text-text-dim">{t('Jami {n} marta', { n: Math.ceil(aylanmaDavomi(s) / s.oraliq) })}</span></p>}
      {uzun && <p role="alert" className="m-0 text-[14px] text-danger">{t(darvozaXato('SOZLAMA_ORALIQ'))}</p>}
    </>}
    {xato && <p role="alert" className="m-0 text-[14px] text-danger">{xato}</p>}
    <Katta asosiy type="submit" disabled={!toliq || band}>{t('Saqlash')}</Katta></form></ModalOyna>;
}

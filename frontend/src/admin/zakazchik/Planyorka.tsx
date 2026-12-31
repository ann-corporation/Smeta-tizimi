/**
 * Planyorka.tsx - obyekt yig'ilishi bayoni (/admin/murojaatlar?bolim=planyorka). Obyekt egasi yozadi va yakunlaydi, qatnashgan buyurtmachi, nazoratchi va
 * subpudratchi ko'radi. Har qaror - mavjud topshiriq: holati va amallari shu yerda ham o'sha /api/topshiriq orqali. Ruxsat serverda.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2 } from 'lucide-react';
import { sbT2ObyektlarOlKomp, type T2Obyekt } from '../../api/supabase';
import { kompaniyaAzolariOl, type KompaniyaAzo } from '../../api/t2-men';
import {
  planyorkaBekor, planyorkaOl, planyorkaSaqla, planyorkaTanlovOl, planyorkaXato, planyorkaYakunla, planyorkalarOl, yangiQoralama,
  type PlanyorkaBand, type PlanyorkaQisqa, type PlanyorkaQoralama, type PlanyorkaTafsilot, type TanlovTomon,
} from '../../api/t2-planyorka';
import type { TomonJavob } from '../../api/t2-tomon';
import { harakatlar, topshiriqOtish, topshiriqXato, type TopshiriqHolat } from '../../api/t2-topshiriq';
import { t } from '../../i18n/til';
import { bugunToshkent } from '../../lib/aosr-sana';
import { HujjatKorinish } from '../../umumiy/hujjat/HujjatKorinish';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';
import { matnSora, tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { toast } from '../../umumiy/ui/Toast';
import { HOLAT_NOMI } from '../sahifalar/Topshiriqlar';
import { azoNomi } from '../sahifalar/TopshiriqIjrochi';
import { Bolim } from './tomon-ui';
import { inp, rolMatni, tugma, tugmaAsosiy } from './tomon-yordam';
import { YuklashXatosi } from './YuklashXatosi';

type Xato = Extract<TomonJavob<unknown>, { ok: false }>;
const xatoMatni = (r: Xato) => { const x = planyorkaXato(r); return t(x.matn, { n: x.n }); };
const kunMatni = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
const katta = `${inp} mt-1 block min-h-[44px] w-full`;

/* ───────── Tahrir (qoralama) ───────── */
function Tahrir({ kompaniyaId, kompaniyaNom, boshi, obyektNom, azolar, onSaqlandi, onYop }: {
  kompaniyaId: number; kompaniyaNom: string; boshi: PlanyorkaQoralama; obyektNom: string; azolar: readonly KompaniyaAzo[]; onSaqlandi: (id: number) => void; onYop: () => void;
}) {
  const [q, setQ] = useState(boshi);
  const [tanlov, setTanlov] = useState<TanlovTomon[] | null>(null);
  const [xato, setXato] = useState('');
  const [band, setBand] = useState(false);
  useEffect(() => {
    let faol = true;
    void planyorkaTanlovOl(kompaniyaId, boshi.obyektId).then((r) => { if (!faol) return; if (r.ok) setTanlov(r.natija.tomonlar); else { setTanlov([]); setXato(xatoMatni(r)); } });
    return () => { faol = false; };
  }, [kompaniyaId, boshi.obyektId]);
  const bandOl = (i: number, o: Partial<PlanyorkaQoralama['bandlar'][number]>) => setQ((p) => ({ ...p, bandlar: p.bandlar.map((b, k) => (k === i ? { ...b, ...o } : b)) }));
  const tomonAlmash = (id: number, bor: boolean) => setQ((p) => ({
    ...p, tomonlar: bor ? [...p.tomonlar, { kompaniya_id: id, vakillar: '' }] : p.tomonlar.filter((x) => x.kompaniya_id !== id),
    /* Qatnashchidan chiqarilgan firma mas'ul bo'lib qolmaydi. */
    bandlar: bor ? p.bandlar : p.bandlar.map((b) => (b.ijrochi_kompaniya_id === id ? { ...b, ijrochi_kompaniya_id: null } : b)),
  }));
  const vakil = (id: number, v: string) => setQ((p) => ({ ...p, tomonlar: p.tomonlar.some((x) => x.kompaniya_id === id) ? p.tomonlar.map((x) => (x.kompaniya_id === id ? { ...x, vakillar: v } : x)) : [...p.tomonlar, { kompaniya_id: id, vakillar: v }] }));
  const bor = (id: number) => q.tomonlar.find((x) => x.kompaniya_id === id);
  const masullar = (tanlov ?? []).filter((x) => x.topshiriq_mumkin && bor(x.kompaniya_id));
  /* Bo'sh qatorlar yuborilmaydi; saqlash va yakunlash bitta yo'ldan. */
  const saqla = async (yakunla: boolean) => {
    const bandlar = q.bandlar.filter((b) => b.matn.trim());
    if (yakunla) {
      const i = bandlar.findIndex((b) => b.ijrochi_kompaniya_id != null && !b.muddat);
      if (!bandlar.length) { setXato(t('Kamida bitta qaror yoki ma’lumot yozing.')); return; }
      if (i >= 0) { setXato(t('{n}-qaror: mas’ul bor, muddat yo‘q. Muddatni kiriting.', { n: i + 1 })); return; }
      const soni = bandlar.filter((b) => b.ijrochi_kompaniya_id != null).length;
      if (!(await tasdiqSora({ matn: t('Bayon yakunlansinmi? {n} ta qaror mas’ullarga topshiriq bo‘lib boradi, qatnashchilar bayonni ko‘radi. Keyin o‘zgartirib bo‘lmaydi.', { n: soni }) }))) return;
    }
    setBand(true); setXato('');
    const r = await planyorkaSaqla(kompaniyaId, { ...q, bandlar });
    if (!r.ok) { setBand(false); setXato(xatoMatni(r)); return; }
    setQ((p) => ({ ...p, id: r.natija.id, versiya: r.natija.versiya }));
    if (yakunla) {
      const y = await planyorkaYakunla(kompaniyaId, r.natija.id, r.natija.versiya);
      if (!y.ok) { setBand(false); setXato(xatoMatni(y)); return; }
      toast(t('{r}-bayon yakunlandi, {n} ta topshiriq berildi', { r: y.natija.raqam, n: y.natija.topshiriq_soni }), 'ok');
    } else toast(t('Qoralama saqlandi'), 'ok');
    setBand(false); onSaqlandi(r.natija.id);
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-3">
        <p className="m-0 text-xs text-text-dim">{t('Obyekt')}<b className="mt-1 block text-sm text-text">{obyektNom}</b></p>
        <label className="text-xs text-text-dim">{t('Yig‘ilish sanasi')}<input type="date" className={katta} value={q.sana} onChange={(e) => setQ({ ...q, sana: e.target.value })} /></label>
        <label className="text-xs text-text-dim">{t('Joyi')}<input className={katta} maxLength={200} value={q.joy} onChange={(e) => setQ({ ...q, joy: e.target.value })} /></label>
        <label className="text-xs text-text-dim md:col-span-3">{t('Kun tartibi')}<textarea className={`${inp} mt-1 block h-16 w-full`} maxLength={2000} value={q.izoh} onChange={(e) => setQ({ ...q, izoh: e.target.value })} /></label>
      </div>
      <fieldset className="m-0 space-y-2 rounded border border-border p-2">
        <legend className="px-1 text-xs text-text-dim">{t('Kim qatnashdi')}</legend>
        <label className="grid items-center gap-2 text-sm md:grid-cols-[minmax(200px,1fr)_2fr]"><span className="font-medium">{kompaniyaNom}</span>
          <input className={katta} maxLength={500} placeholder={t('Qatnashgan odamlar')} aria-label={`${t('Qatnashgan odamlar')}: ${kompaniyaNom}`} value={bor(kompaniyaId)?.vakillar ?? ''} onChange={(e) => vakil(kompaniyaId, e.target.value)} /></label>
        {tanlov == null ? <p className="m-0 text-xs text-text-dim">{t('Yuklanmoqda…')}</p> : tanlov.length === 0
          ? <p className="m-0 text-xs text-text-dim">{t('Bu obyekt hali boshqa firmaga ochilmagan: bayonni faqat firmangiz ko‘radi. Ochish: Tomonlar aloqasi.')}</p>
          : tanlov.map((x) => (
            <div key={x.kompaniya_id} className="grid items-center gap-2 text-sm md:grid-cols-[minmax(200px,1fr)_2fr]">
              <label className="inline-flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={!!bor(x.kompaniya_id)} onChange={(e) => tomonAlmash(x.kompaniya_id, e.target.checked)} />
                <span>{x.nom} <span className="text-xs text-text-dim">({rolMatni(x.rol)}{x.topshiriq_mumkin ? '' : `, ${t('topshiriq berilmaydi')}`})</span></span></label>
              {bor(x.kompaniya_id) && <input className={katta} maxLength={500} placeholder={t('Qatnashgan odamlar')} aria-label={`${t('Qatnashgan odamlar')}: ${x.nom}`} value={bor(x.kompaniya_id)?.vakillar ?? ''} onChange={(e) => vakil(x.kompaniya_id, e.target.value)} />}
            </div>))}
      </fieldset>
      <ol className="m-0 list-none space-y-2 p-0">
        {q.bandlar.map((b, i) => (
          <li key={i} className="space-y-2 rounded border border-border p-2" data-testid="planyorka-band">
            <div className="flex items-start gap-2"><b className="mt-2 text-sm">{i + 1}.</b>
              <textarea className={`${inp} block h-16 w-full`} maxLength={1000} placeholder={t('Nima qaror qilindi')} aria-label={t('{n}-qaror matni', { n: i + 1 })} value={b.matn} onChange={(e) => bandOl(i, { matn: e.target.value })} />
              <button type="button" className={`${tugma} min-h-[44px]`} aria-label={t('{n}-qarorni olib tashlash', { n: i + 1 })} onClick={() => setQ({ ...q, bandlar: q.bandlar.filter((_, k) => k !== i) })}><Trash2 size={16} /></button></div>
            <div className="grid gap-2 md:grid-cols-3">
              <label className="text-xs text-text-dim">{t('Mas’ul')}
                <select className={katta} value={b.ijrochi_kompaniya_id ?? ''} onChange={(e) => bandOl(i, { ijrochi_kompaniya_id: e.target.value ? Number(e.target.value) : null, ijrochi_foydalanuvchi_id: null })}>
                  <option value="">{t('Mas’ulsiz (ma’lumot uchun)')}</option><option value={kompaniyaId}>{kompaniyaNom}</option>
                  {masullar.map((x) => <option key={x.kompaniya_id} value={x.kompaniya_id}>{x.nom}</option>)}</select></label>
              {b.ijrochi_kompaniya_id === kompaniyaId && <label className="text-xs text-text-dim">{t('Xodim (ixtiyoriy)')}
                <select className={katta} value={b.ijrochi_foydalanuvchi_id ?? ''} onChange={(e) => bandOl(i, { ijrochi_foydalanuvchi_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">{t('Aniq odamsiz')}</option>{azolar.filter((a) => a.holat === 'faol').map((a) => <option key={a.foydalanuvchi_id} value={a.foydalanuvchi_id}>{azoNomi(a)}</option>)}</select></label>}
              {b.ijrochi_kompaniya_id != null && <label className="text-xs text-text-dim">{t('Muddat')} *<input type="date" className={katta} min={q.sana} value={b.muddat} onChange={(e) => bandOl(i, { muddat: e.target.value })} /></label>}
            </div>
          </li>))}
      </ol>
      <button type="button" className={`${tugma} inline-flex min-h-[44px] items-center gap-1`} onClick={() => setQ({ ...q, bandlar: [...q.bandlar, { matn: '', ijrochi_kompaniya_id: null, ijrochi_foydalanuvchi_id: null, muddat: '' }] })}><Plus size={16} />{t('Qaror qo‘shish')}</button>
      {xato && <div role="alert" className="fz-note fz-note--danger">{xato}</div>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${tugmaAsosiy} min-h-[44px]`} disabled={band} onClick={() => void saqla(true)}>{t('Yakunlash')}</button>
        <button type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={() => void saqla(false)}>{t('Qoralama saqlash')}</button>
        <button type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={onYop}>{t('Yopish')}</button>
      </div>
    </div>
  );
}

/* ───────── Bitta qaror ───────── */
function BandQatori({ b, bosh, kompaniyaId, onOzgardi }: { b: PlanyorkaBand; bosh: string; kompaniyaId: number; onOzgardi: () => void }) {
  const [band, setBand] = useState(false);
  const amallar = b.holat && b.topshiriq_id && b.topshiriq_versiya ? [...(b.yonalish !== 'mendan' && b.yonalish ? harakatlar(b.holat, 'menga') : []), ...(b.yonalish !== 'menga' && b.yonalish ? harakatlar(b.holat, 'mendan') : [])] : [];
  const bajar = async (holat: TopshiriqHolat, izohKerak?: boolean) => {
    const izoh = izohKerak ? ((await matnSora({ matn: t('Sababini yozing'), majburiy: true })) ?? '').trim() : undefined;
    if (izohKerak && !izoh) return;
    setBand(true);
    const r = await topshiriqOtish({ kompaniyaId, topshiriq: { id: b.topshiriq_id!, versiya: b.topshiriq_versiya! }, holat, izoh });
    setBand(false);
    if (!r.ok) toast(t(topshiriqXato(r)), 'danger');
    onOzgardi();
  };
  return (
    <li className={`space-y-1 rounded border p-2 text-sm ${b.kechikkan ? 'border-danger' : 'border-border'}`} data-testid="planyorka-qaror">
      <div className="flex flex-wrap items-start justify-between gap-2"><span className="min-w-0 flex-1 whitespace-pre-line"><b>{bosh}</b> {b.matn}</span>
        {b.holat ? <span className={`fz-stamp ${b.kechikkan || b.holat === 'rad' ? 'fz-stamp--danger' : b.holat === 'tasdiqlandi' ? 'fz-stamp--ok' : 'fz-stamp--info'}`}>{b.kechikkan ? t('Muddati o‘tgan') : t(HOLAT_NOMI[b.holat])}</span>
          : <span className="fz-stamp fz-stamp--draft">{b.ijrochi_kompaniya_id == null ? t('Ma’lumot uchun') : t('Qoralama')}</span>}</div>
      {b.ijrochi_kompaniya_id != null && <p className="m-0 text-xs text-text-dim">{t('Mas’ul')}: {[b.ijrochi_nom, b.ijrochi_ism].filter(Boolean).join(', ')} · {t('Muddat')}: {kunMatni(b.muddat) || t('kiritilmagan')}</p>}
      {b.izoh && <p className="m-0 text-xs text-text-dim">{b.izoh}</p>}
      {amallar.length > 0 && <div className="flex flex-wrap gap-2 pt-1">{amallar.map((h) => (
        <button key={h.holat} type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={() => void bajar(h.holat, h.izohKerak)}>{t(h.nom)}</button>))}</div>}
    </li>
  );
}

/* ───────── Tafsilot ───────── */
function Tafsilot({ d, kompaniyaId, yozaOladi, onYangila, onTahrir }: { d: PlanyorkaTafsilot; kompaniyaId: number; yozaOladi: boolean; onYangila: () => void; onTahrir: () => void }) {
  const { bayon } = d;
  const [korish, setKorish] = useState<{ bytes: Uint8Array; faylNomi: string } | null>(null);
  const [band, setBand] = useState(false);
  const yasa = async () => (await import('../../lib/planyorka/hujjat')).planyorkaHujjat(d, bugunToshkent());
  const bajar = async (f: () => Promise<void>) => { setBand(true); try { await f(); } catch { toast(t('Hujjatni tayyorlab bo‘lmadi'), 'danger'); } finally { setBand(false); } };
  /* Yuklab olish mavjud pullik yo'ldan: hujjat toifasining amaldagi narxi, alohida narx ochilmagan. */
  const yuklab = (pdf: boolean) => bajar(async () => {
    const f = await yasa();
    let { bytes, faylNomi } = f; let mime: string | undefined;
    if (pdf) {
      const [{ korinishdanPdf }, { hujjatKorinishi }] = await Promise.all([import('../../lib/hujjat-pdf/pdf'), import('../../lib/hujjat-yozuvchi')]);
      faylNomi = faylNomi.replace(/\.xlsx$/i, '') + '.pdf'; mime = 'application/pdf';
      bytes = await korinishdanPdf(hujjatKorinishi(f.bytes), { faylNomi, sarlavha: 'Протокол совещания' });
    }
    const [{ hujjatTokenBilan }, { downloadBlob }] = await Promise.all([import('../../lib/token-hujjat'), import('../../lib/construction-document-control/export/download-helper')]);
    const r = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: 'PLANYORKA_BAYONI', sabab: `Протокол совещания № ${bayon.raqam ?? '-'} · ${bayon.obyekt_nom}`, obyekt: bayon.obyekt_id }, () => downloadBlob(bytes, faylNomi, mime));
    toast(r.ok ? r.xabar || t('Hujjat yuklandi') : r.xabar, r.ok ? 'ok' : 'danger');
  });
  const bekor = async () => {
    if (!(await tasdiqSora({ matn: t('Qoralama bekor qilinsinmi?'), xavfli: true }))) return;
    const r = await planyorkaBekor(kompaniyaId, bayon.id, bayon.versiya);
    if (!r.ok) toast(xatoMatni(r), 'danger');
    onYangila();
  };
  return (
    <div className="space-y-3">
      <div><h3 className="m-0 text-base">{bayon.raqam ? t('Planyorka bayoni № {n}', { n: bayon.raqam }) : t('Qoralama')}</h3>
        <p className="m-0 text-xs text-text-dim">{[bayon.obyekt_nom, kunMatni(bayon.sana), bayon.joy, bayon.egasimi ? null : bayon.egasi_nom].filter(Boolean).join(' · ')}</p></div>
      {bayon.izoh && <p className="m-0 whitespace-pre-line text-sm">{bayon.izoh}</p>}
      <p className="m-0 text-xs text-text-dim">{t('Qatnashdi')}: {d.tomonlar.map((x) => [x.nom, x.vakillar].filter(Boolean).join(' - ')).join('; ')}</p>
      <ul className="m-0 list-none space-y-2 p-0">{d.bandlar.map((b) => <BandQatori key={b.id} b={b} bosh={`${b.tartib}.`} kompaniyaId={kompaniyaId} onOzgardi={onYangila} />)}</ul>
      {d.oldingi.length > 0 && <div className="space-y-2"><h4 className="m-0 text-sm">{t('Oldingi bayonlardan yopilmagan qarorlar')}</h4>
        <ul className="m-0 list-none space-y-2 p-0">{d.oldingi.map((b) => <BandQatori key={b.id} b={b} bosh={`№ ${b.raqam}, ${kunMatni(b.sana)}:`} kompaniyaId={kompaniyaId} onOzgardi={onYangila} />)}</ul></div>}
      <div className="flex flex-wrap gap-2">
        {bayon.holat === 'qoralama' && bayon.egasimi && yozaOladi && <>
          <button type="button" className={`${tugmaAsosiy} min-h-[44px]`} onClick={onTahrir}>{t('Tahrirlash va yakunlash')}</button>
          <button type="button" className={`${tugma} min-h-[44px]`} onClick={() => void bekor()}>{t('Bekor qilish')}</button></>}
        <button type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={() => void bajar(async () => setKorish(await yasa()))}>{t('Hujjatni ko‘rish')}</button>
        {bayon.holat === 'yakunlandi' && <>
          <button type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={() => void yuklab(false)}>{t('Hujjatni yuklab olish (.xlsx)')}</button>
          <button type="button" className={`${tugma} min-h-[44px]`} disabled={band} onClick={() => void yuklab(true)}>{t('PDF yuklab olish')}</button></>}
      </div>
      {korish && createPortal(<HujjatKorinish bytes={korish.bytes} faylNomi={korish.faylNomi} yuklabOlishYoq={t('Yuklab olish bayon ostidagi tugmada')} onClose={() => setKorish(null)} />, document.body)}
    </div>
  );
}

const qoralamadan = (d: PlanyorkaTafsilot): PlanyorkaQoralama => ({ ...yangiQoralama(d.bayon.obyekt_id, d.bayon.sana), id: d.bayon.id, versiya: d.bayon.versiya, joy: d.bayon.joy ?? '', izoh: d.bayon.izoh ?? '',
  tomonlar: d.tomonlar.map((x) => ({ kompaniya_id: x.kompaniya_id, vakillar: x.vakillar ?? '' })),
  bandlar: d.bandlar.map((b) => ({ matn: b.matn, ijrochi_kompaniya_id: b.ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id: b.ijrochi_foydalanuvchi_id, muddat: b.muddat ?? '' })) });

export function Planyorka({ kompaniyaId, kompaniyaNom, boshId }: { kompaniyaId: number; kompaniyaNom: string; boshId: number | null }) {
  const [royxat, setRoyxat] = useState<PlanyorkaQisqa[] | null>(null);
  const [keyingi, setKeyingi] = useState<number | null>(null);
  const [yozaOladi, setYozaOladi] = useState(false);
  const [xato, setXato] = useState('');
  const [tanlangan, setTanlangan] = useState<number | null>(boshId);
  const [d, setD] = useState<PlanyorkaTafsilot | null>(null);
  const [dXato, setDXato] = useState('');
  const [tahrir, setTahrir] = useState<{ q: PlanyorkaQoralama; nom: string } | null>(null);
  const [obyektlar, setObyektlar] = useState<T2Obyekt[]>([]);
  const [azolar, setAzolar] = useState<KompaniyaAzo[]>([]);
  const sorov = useRef(0);
  useEffect(() => { if (boshId) { setTanlangan(boshId); setTahrir(null); } }, [boshId]);
  const yukla = useCallback(async (keyinId?: number) => {
    const r = await planyorkalarOl(kompaniyaId, { keyinId });
    if (!r.ok) { setXato(xatoMatni(r)); return; }
    setXato(''); setYozaOladi(r.natija.yoza_oladi); setKeyingi(r.natija.keyingi_id);
    setRoyxat((p) => (keyinId && p ? [...p, ...r.natija.qatorlar] : r.natija.qatorlar));
  }, [kompaniyaId]);
  const och = useCallback(async (id: number) => {
    const tartib = ++sorov.current;
    const r = await planyorkaOl(kompaniyaId, id);
    if (tartib !== sorov.current) return; // boshqa bayon tanlangan: eski javob tashlanadi
    if (r.ok) { setD(r.natija); setDXato(''); } else { setD(null); setDXato(xatoMatni(r)); }
  }, [kompaniyaId]);
  useEffect(() => { void yukla(); }, [yukla]);
  useEffect(() => { setD(null); setDXato(''); if (tanlangan) void och(tanlangan); }, [tanlangan, och]);
  useEffect(() => {
    if (!yozaOladi) return;
    void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => setObyektlar((r.ok ? r.qatorlar ?? [] : []) as T2Obyekt[]));
    void kompaniyaAzolariOl(kompaniyaId).then((a) => setAzolar(a ?? [])).catch(() => setAzolar([]));
  }, [kompaniyaId, yozaOladi]);
  const yangila = () => { void yukla(); if (tanlangan) void och(tanlangan); };

  if (tahrir) return (
    <Bolim sarlavha={tahrir.q.id ? 'Qoralamani tahrirlash' : 'Yangi planyorka bayoni'}>
      <Tahrir key={tahrir.q.operationId} kompaniyaId={kompaniyaId} kompaniyaNom={kompaniyaNom} boshi={tahrir.q} obyektNom={tahrir.nom} azolar={azolar} onYop={() => { setTahrir(null); yangila(); }}
        onSaqlandi={(id) => { setTahrir(null); setTanlangan(id); void yukla(); void och(id); }} />
    </Bolim>);
  return (
    <div className="space-y-3">
      {yozaOladi && <label className="block max-w-md text-xs text-text-dim">{t('Yangi bayon: obyektni tanlang')}
        <select className={katta} value="" onChange={(e) => { const o = obyektlar.find((x) => x.id === Number(e.target.value)); if (o) setTahrir({ q: yangiQoralama(o.id, bugunToshkent()), nom: o.nom }); }}>
          <option value="">{t('— obyektni tanlang —')}</option><ObyektOptionlari obyektlar={obyektlar} /></select></label>}
      {xato && <YuklashXatosi xato={xato} qayta={() => void yukla()} />}
      <div className="grid gap-3 lg:grid-cols-[minmax(300px,1fr)_minmax(0,2fr)]">
        <Bolim sarlavha="Bayonlar">
          {royxat == null ? (xato ? null : <p className="text-sm text-text-dim">{t('Yuklanmoqda…')}</p>) : royxat.length === 0 ? <p className="text-sm text-text-dim">{t(yozaOladi ? 'Hali bayon yo‘q. Yuqorida obyektni tanlab boshlang.' : 'Siz qatnashgan planyorka bayoni yo‘q.')}</p> : (
            <ul className="m-0 max-h-[65vh] list-none space-y-1 overflow-auto p-0">{royxat.map((x) => (
              <li key={x.id}><button type="button" aria-pressed={tanlangan === x.id} onClick={() => setTanlangan(x.id)} className={`min-h-[44px] w-full rounded border px-2 py-1.5 text-left text-xs hover:border-accent ${tanlangan === x.id ? 'border-accent bg-accent/10' : 'border-border'}`}>
                <span className="flex items-center justify-between gap-2"><b>{x.raqam ? `№ ${x.raqam}` : t('Qoralama')} · {kunMatni(x.sana)}</b>
                  {x.kechikkan > 0 && <span className="fz-stamp fz-stamp--danger">{t('muddati o‘tgan: {n}', { n: x.kechikkan })}</span>}</span>
                <span className="block text-text-dim">{[x.obyekt_nom, x.egasimi ? null : x.egasi_nom, x.holat === 'yakunlandi' ? t('ochiq qaror: {n}', { n: x.ochiq }) : null, x.rad > 0 ? t('rad etilgan: {n}', { n: x.rad }) : null].filter(Boolean).join(' · ')}</span></button></li>))}
              {keyingi && <li><button type="button" className={`${tugma} min-h-[44px] w-full`} onClick={() => void yukla(keyingi)}>{t('Yana ko‘rsatish')}</button></li>}</ul>)}
        </Bolim>
        <Bolim sarlavha="Bayon">
          {tanlangan == null ? <p className="text-sm text-text-dim">{t('Ro‘yxatdan bayonni tanlang')}</p> : dXato ? <YuklashXatosi xato={dXato} qayta={() => void och(tanlangan)} />
            : !d ? <p className="text-sm text-text-dim">{t('Yuklanmoqda…')}</p>
              : <Tafsilot key={d.bayon.id} d={d} kompaniyaId={kompaniyaId} yozaOladi={yozaOladi} onYangila={yangila} onTahrir={() => setTahrir({ q: qoralamadan(d), nom: d.bayon.obyekt_nom })} />}
        </Bolim>
      </div>
    </div>
  );
}

/**
 * DavalcheskiyAkt.tsx — «давальческие материалы» hujjatlari formasi (Hujjat shablonlari ichida; DefektAkt.tsx bilan bir xil andoza):
 *   qabul   — «Акт приёма-передачи давальческих материалов»,
 *   hisobot — «Отчёт об использовании давальческих материалов».
 * Obyekt va davr tanlanadi; materiallar smetadan (faol versiya, faqat kerakli qatorlar), norma/fakt/kirim — mavjud M-29 hisobidan.
 * Ma'lumot modelida material egasi belgisi yo'q: materialni foydalanuvchi shu yerda belgilaydi, tanlov brauzerda eslab qolinadi.
 * Tomonlar/shartnoma/imzochilar reestrdan to'ladi (qayerdan olingani ko'rsatiladi, o'zgartirish mumkin). Narx yo'q; noma'lum — «to'ldirilmagan».
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sbT2ObyektlarOlKomp } from '../../api/supabase';
import { sbObyektManzilOl } from '../../api/t2-aosr';
import { shartnomaLiniyaOl } from '../../api/t2-shartnoma-liniya';
import { useHujjatTomonlari } from '../../umumiy/hujjat/HujjatTomonlari';
import { useGlobalObyektId } from '../../umumiy/kontekst/PTOWorkspaceContext';
import { toast } from '../../umumiy/ui/Toast';
import { qidiruvdaBor } from '../../i18n/lotin-kirill';
import { t } from '../../i18n/til';
import { m29Hisobla } from '../../lib/m29';
import { m29KirishOl } from '../../lib/oylik-hujjat/m29';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { HUJJAT_TURLARI } from '../../lib/hujjat-dvigatel/reestr';
import { diskJoy } from '../../lib/disk-joy';
import { bugunToshkent } from '../../lib/aosr-sana';
import { birlikJami, davQoralamaOl, davQoralamaYoz, davalcheskiyQatorlari, davalcheskiyToliqligi, smetaMateriallari, type DavKirish, type DavMiqdor, type DavQator, type DavTur, type SmetaMaterial } from '../../lib/hujjat-aylanish/davalcheskiy';
import type { M29Kirish, M29Natija } from '../../lib/m29';
import { Maydon, Yetmaydi, type Manba } from './DefektAkt';
import { inp, tugma, tugmaAsosiy } from './tomon-yordam';
import { ObyektOptionlari } from '../../umumiy/ui/ObyektOptionlari';

const bosh = (v: string | null | undefined) => !(v ?? '').trim();
const MAX_TAKLIF = 60;
const son = (v: number | null) => (v == null ? null : v.toLocaleString('ru-RU', { maximumFractionDigits: 3 }));

const USTUNLAR: Record<DavTur, ReadonlyArray<{ k: DavMiqdor; nom: string }>> = {
  qabul: [{ k: 'smeta', nom: 'Smeta bo‘yicha' }, { k: 'qabul', nom: 'Buyurtmachidan qabul qilingan' }],
  hisobot: [{ k: 'qabul', nom: 'Buyurtmachidan olingan' }, { k: 'norma', nom: 'Norma bo‘yicha sarf' }, { k: 'fakt', nom: 'Amalda sarf' }, { k: 'qoldiq', nom: 'Qaytariladigan qoldiq' }, { k: 'farq', nom: 'Farq (amalda − norma)' }],
};

/* ───────── Sof ko'rinish ───────── */
export type DavKorinishProps = {
  tur: DavTur; obyektlar: ReadonlyArray<{ id: number; nom: string }>; obyektId: number | null; tanlaObyekt: (id: number | null) => void;
  davr: string; davrOzgar: (v: string) => void; royxat: SmetaMaterial[] | null; xato?: string; ogoh?: string;
  tanlangan: ReadonlySet<string>; belgila: (kalit: string, bor: boolean) => void; qatorlar: DavQator[];
  q: Record<string, string>; ol: (k: string, v: string) => void; manbalar: Partial<Record<string, Manba>>;
};

function Hujayra({ v }: { v: number | null }) {
  return <td className="px-2 py-1 text-right tabular-nums">{v == null ? <Yetmaydi /> : son(v)}</td>;
}

export function DavKorinish({ tur, obyektlar, obyektId, tanlaObyekt, davr, davrOzgar, royxat, xato, ogoh, tanlangan, belgila, qatorlar, q, ol, manbalar }: DavKorinishProps) {
  const [izla, setIzla] = useState('');
  const korinadi = useMemo(() => (royxat ?? []).filter((x) => !izla.trim() || qidiruvdaBor(`${x.nom} ${x.birlik ?? ''}`, izla)).slice(0, MAX_TAKLIF), [royxat, izla]);
  const ustunlar = USTUNLAR[tur];
  const jami = useMemo(() => birlikJami(qatorlar, ustunlar.map((u) => u.k)), [qatorlar, ustunlar]);
  return (
    <div className="space-y-3" data-testid="davalcheskiy-akt">
      <p className="text-xs text-text-dim">{t('Buyurtmachi materiallari (давальческие): ro‘yxat smetadan, miqdorlar ombor va M-29 hisobidan. Hujjatda narx yo‘q.')}</p>
      <div className="grid gap-2 md:grid-cols-4">
        <label className="text-xs text-text-dim md:col-span-2">{t('Obyekt')}{obyektId == null && <Yetmaydi />}
          <select className={`${inp} mt-1 block w-full`} value={obyektId ?? ''} onChange={(e) => tanlaObyekt(e.target.value ? Number(e.target.value) : null)}>
            <option value="">{t('— obyektni tanlang —')}</option><ObyektOptionlari yordamchi obyektlar={obyektlar} /></select></label>
        <label className="text-xs text-text-dim">{t('Davr (shu oy oxirigacha, boshidan)')}{bosh(davr) && <Yetmaydi />}
          <input type="month" className={`${inp} mt-1 block w-full`} value={davr} onChange={(e) => davrOzgar(e.target.value)} /></label>
        <Maydon nom="Manzil" k="manzil" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Shartnoma (raqam, sana)" k="shartnoma" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Buyurtmachi" k="zakazchik" q={q} ol={ol} manbalar={manbalar} />
        <Maydon nom="Pudratchi" k="pudratchi" q={q} ol={ol} manbalar={manbalar} />
        {tur === 'hisobot' && <Maydon nom="Texnik nazorat" k="texnadzor" q={q} ol={ol} manbalar={manbalar} kerak={false} />}
      </div>

      <section aria-label={t('Materiallar')} className="space-y-2">
        <div className="text-xs font-semibold">{t('Buyurtmachi materiallari')} ({tanlangan.size}){tanlangan.size === 0 && <Yetmaydi />}</div>
        <p className="text-[11px] text-text-dim">{t('Tizimda material egasi belgilanmaydi — buyurtmachiga tegishli materiallarni o‘zingiz belgilang. Ombor kirimi umumiy ko‘rsatiladi; faqat buyurtmachi materialiga tegishli bo‘lsa belgilang.')}</p>
        {ogoh && <p className="text-xs text-danger" role="status">{ogoh}</p>}
        {xato && <p className="text-xs text-danger" role="alert">{xato}</p>}
        {royxat == null && obyektId != null && !xato && <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>}
        {obyektId == null && <p className="text-xs text-text-dim">{t('Avval obyektni tanlang.')}</p>}
        {royxat != null && <div className="space-y-1 rounded border border-border p-2">
          <label className="text-xs text-text-dim">{t('Material nomi')}
            <input className={`${inp} mt-1 block w-full`} value={izla} onChange={(e) => setIzla(e.target.value)} placeholder={t('Material nomi')} /></label>
          <ul className="max-h-56 space-y-0.5 overflow-auto" aria-label={t('Smeta materiallari')}>
            {korinadi.map((x) => (
              <li key={x.kalit}><label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-xs hover:bg-surface-2">
                <input type="checkbox" className="mt-0.5" checked={tanlangan.has(x.kalit)} onChange={(e) => belgila(x.kalit, e.target.checked)} />
                <span className="min-w-0 break-words">{x.nom}<span className="text-text-dim"> · {x.birlik ?? '—'} · {son(x.smeta) ?? '—'}</span></span></label></li>))}
            {!korinadi.length && <li className="px-1.5 py-1 text-xs text-text-dim">{t('Mos material topilmadi.')}</li>}
          </ul>
        </div>}
      </section>

      {qatorlar.length > 0 && <section aria-label={t('Hujjat qatorlari')} className="overflow-x-auto">
        <table className="w-full min-w-[360px] border-collapse text-xs" data-testid="dav-jadval">
          <thead><tr className="border-b border-border text-left text-text-dim">
            <th className="px-2 py-1 font-normal">{t('Material')}</th><th className="px-2 py-1 font-normal">{t('Birlik')}</th>
            {ustunlar.map((u) => <th key={u.k} className="px-2 py-1 text-right font-normal">{t(u.nom)}</th>)}</tr></thead>
          <tbody>
            {qatorlar.map((x) => (
              <tr key={x.kalit} className="border-b border-border/60" data-testid="dav-qator">
                <td className="px-2 py-1 break-words">{x.nom}</td><td className="px-2 py-1">{x.birlik ?? <Yetmaydi />}</td>
                {ustunlar.map((u) => <Hujayra key={u.k} v={x[u.k]} />)}</tr>))}
            {jami.map((j) => (
              <tr key={j.birlik ?? '-'} className="font-semibold" data-testid="dav-jami">
                <td className="px-2 py-1">{t('Jami')}</td><td className="px-2 py-1">{j.birlik ?? '—'}</td>
                {ustunlar.map((u) => <Hujayra key={u.k} v={j.qiymat[u.k]} />)}</tr>))}
          </tbody>
        </table>
      </section>}
    </div>
  );
}

/* ───────── Konteyner ───────── */
export function DavalcheskiyAkt({ kompaniyaId, kompaniyaNom, tur, q, ol }: { kompaniyaId: number; kompaniyaNom: string | null; tur: DavTur; q: Record<string, string>; ol: (k: string, v: string) => void }) {
  const [obyektlar, setObyektlar] = useState<Array<{ id: number; nom: string }>>([]);
  const [obyektId, setObyektId] = useState<number | null>(null);
  const [kirish, setKirish] = useState<M29Kirish | null>(null);
  const [xato, setXato] = useState('');
  const [ogoh, setOgoh] = useState('');
  const [davr, setDavr] = useState('');
  const [tanlangan, setTanlangan] = useState<ReadonlySet<string>>(new Set());
  const [manbalar, setManbalar] = useState<Partial<Record<string, Manba>>>({});
  const [yetishmaydi, setYetishmaydi] = useState<Array<{ nom: string; sabab: string }>>([]);
  const [globalId] = useGlobalObyektId();
  const [nomlar, , tafsilot] = useHujjatTomonlari(kompaniyaId, obyektId);
  const avto = useRef<Record<string, string>>({});
  const qRef = useRef(q); qRef.current = q;

  useEffect(() => { let bekor = false; void sbT2ObyektlarOlKomp(kompaniyaId).then((r) => { if (!bekor && r.ok) setObyektlar((r.qatorlar ?? []).map((o) => ({ id: o.id, nom: o.nom }))); }); return () => { bekor = true; }; }, [kompaniyaId]);

  const tanla = useCallback((id: number | null) => {
    setObyektId(id); setKirish(null); setXato(''); setOgoh(''); setYetishmaydi([]);
    const dr = id != null ? davQoralamaOl(globalThis.localStorage, kompaniyaId, id) : null;
    setTanlangan(new Set(dr?.tanlangan ?? []));
    ol('obyekt', obyektlar.find((o) => o.id === id)?.nom ?? '');
  }, [kompaniyaId, obyektlar, ol]);
  useEffect(() => { if (obyektId == null && globalId != null && obyektlar.some((o) => o.id === globalId)) tanla(globalId); }, [globalId, obyektlar, obyektId, tanla]);

  // Smeta (faqat kerakli qatorlar, narxsiz) + F2 + ombor — mavjud M-29 yuklagichi.
  useEffect(() => {
    if (obyektId == null) return;
    let bekor = false;
    void m29KirishOl(obyektId, { yengil: true }).then((y) => {
      if (bekor) return;
      setKirish(y.kirish); setOgoh(y.ogoh);
      setDavr((eski) => eski || y.oylar[y.oylar.length - 1] || bugunToshkent().slice(0, 7));
    }).catch((e) => { if (!bekor) setXato(e instanceof Error ? e.message : t('Yuklanmadi.')); });
    return () => { bekor = true; };
  }, [obyektId]);

  /** Faqat bo'sh yoki avvalgi avto-qiymat turgan maydonni almashtiradi: qo'lda yozilgan qiymat saqlanadi. */
  const toldir = useCallback((k: string, v: string | null | undefined, manba: Manba) => {
    const yangi = (v ?? '').trim(); if (!yangi) return;
    const joriy = (qRef.current[k] ?? '').trim();
    if (joriy && joriy !== avto.current[k]) return;
    avto.current[k] = yangi; ol(k, yangi); setManbalar((m) => ({ ...m, [k]: manba }));
  }, [ol]);

  useEffect(() => {
    const oid = obyektId; if (oid == null) return;
    let bekor = false;
    void Promise.all([sbObyektManzilOl(oid).catch(() => null), shartnomaLiniyaOl(kompaniyaId).catch(() => null)]).then(([manzil, l]) => {
      if (bekor) return;
      const lin = l && l.ok ? l.natija : null;
      const ob = lin?.obyektlar.find((o) => o.id === oid);
      const sh = lin?.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
      toldir('manzil', manzil, 'obyekt');
      toldir('shartnoma', sh ? `№ ${sh.raqam}${sh.nom ? `, ${sh.nom}` : ''}` : null, 'shartnoma');
    });
    return () => { bekor = true; };
  }, [obyektId, kompaniyaId, toldir]);

  useEffect(() => {
    if (obyektId == null || !tafsilot || tafsilot.yuklanmoqda) return;
    toldir('zakazchik', nomlar.zakazchik, 'reestr');
    toldir('pudratchi', nomlar.pudratchi, 'reestr');
    toldir('texnadzor', nomlar.texnadzor, 'reestr');
    if (bosh(qRef.current.pudratchi) && kompaniyaNom) toldir('pudratchi', kompaniyaNom, 'kompaniya');
  }, [obyektId, tafsilot, nomlar.zakazchik, nomlar.pudratchi, nomlar.texnadzor, kompaniyaNom, toldir]);

  const royxat = useMemo(() => (kirish ? smetaMateriallari(kirish.smeta) : null), [kirish]);
  const natija: M29Natija | null = useMemo(() => (kirish && /^\d{4}-\d{2}$/.test(davr) ? m29Hisobla(kirish, davr) : null), [kirish, davr]);
  const qatorlar = useMemo(() => (royxat ? davalcheskiyQatorlari(royxat, natija, tanlangan) : []), [royxat, natija, tanlangan]);

  const belgila = useCallback((kalit: string, bor: boolean) => {
    setTanlangan((eski) => {
      const yangi = new Set(eski); if (bor) yangi.add(kalit); else yangi.delete(kalit);
      if (obyektId != null) davQoralamaYoz(globalThis.localStorage, kompaniyaId, obyektId, { tanlangan: [...yangi] });
      return yangi;
    });
  }, [kompaniyaId, obyektId]);

  const kirishYasa = (): DavKirish => ({
    raqam: q.raqam, sana: q.sana || bugunToshkent(), obyekt: q.obyekt, manzil: q.manzil, shartnoma: q.shartnoma,
    zakazchik: q.zakazchik, pudratchi: q.pudratchi?.trim() || kompaniyaNom, texnadzor: q.texnadzor, davr, qatorlar, xulosa: q.xulosa,
  });
  const yukla = async () => {
    const k = kirishYasa();
    const { davalcheskiyYoz } = await import('../../lib/hujjat-aylanish/davalcheskiy-hujjat');
    const { downloadBlob } = await import('../../lib/construction-document-control/export/download-helper');
    const r = davalcheskiyYoz(tur, k);
    // Token kaliti — mavjud M-29 kaliti (material hujjati); yangi narx kaliti qo'shilmaydi.
    const tk = await hujjatTokenBilan({ kompaniyaId, bytes: r.bytes, hujjat: HUJJAT_TURLARI.m29.tokenKalit as string, obyekt: obyektId,
      disk: diskJoy({ tur: 'hujjat_aylanish', kompaniyaId, qism: '-', qismNom: '', faylNomi: r.faylNomi }), sabab: `davalcheskiy_${tur} · ${q.obyekt ?? ''} · ${q.raqam ?? ''}` }, () => downloadBlob(r.bytes, r.faylNomi));
    if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
    if (tk.xabar) toast(tk.xabar, 'ok');
    setYetishmaydi(davalcheskiyToliqligi(tur, k));
  };

  return (
    <div className="space-y-3">
      <DavKorinish tur={tur} obyektlar={obyektlar} obyektId={obyektId} tanlaObyekt={tanla} davr={davr} davrOzgar={setDavr} royxat={royxat} xato={xato} ogoh={ogoh}
        tanlangan={tanlangan} belgila={belgila} qatorlar={qatorlar} q={q} ol={ol} manbalar={manbalar} />
      <label className="block text-xs text-text-dim">{t('Qo‘shimcha izoh (hujjat oxirida)')}
        <textarea className={`${inp} mt-1 block h-14 w-full`} value={q.xulosa ?? ''} onChange={(e) => ol('xulosa', e.target.value)} /></label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={tugmaAsosiy} onClick={() => void yukla()} disabled={obyektId == null}>{t('Hujjatni yuklab olish (.xlsx)')}</button>
        <button type="button" className={tugma} onClick={() => setYetishmaydi(davalcheskiyToliqligi(tur, kirishYasa()))} disabled={obyektId == null}>{t('Nima yetishmayapti?')}</button>
      </div>
      {yetishmaydi.length > 0 && <ul className="list-disc pl-5 text-xs text-danger" data-testid="dav-yetishmaydi">{yetishmaydi.map((y) => <li key={y.nom}>{y.nom}: {y.sabab}</li>)}</ul>}
    </div>
  );
}

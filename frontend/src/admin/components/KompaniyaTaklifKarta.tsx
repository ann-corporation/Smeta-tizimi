/**
 * «Tashqi kompaniyani taklif qilish» — shartnoma tomoni (yoki INN/nom) bo'yicha bir martalik havola yaratadi (KOMPANIYA-ONBOARDING-20261203).
 * Server doirali taklifni bilsa (20270219130000) — aniq obyekt/shartnoma tanlanadigan forma (TaklifDoiraForma); bilmasa — avvalgi doirasiz forma.
 * Havola/kod faqat yaratilganda BIR MARTA ko'rsatiladi (bazada faqat xesh). Faqat rahbariyat (isDirector). Superadmin ko'rigi — KompaniyaTaklifTekshiruv.
 */
import { useEffect, useState } from 'react';
import { Copy, Link2, Loader2, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { TaklifDoiraForma, type TaklifYuki } from './TaklifDoiraForma';
import { taklifRolNomi, type TaklifRoli } from './taklif-rollari';
import { doiraVariantOl, hamkorgaDoiraOch, taklifBekor, taklifTomonlari, taklifYarat, takliflarRoyxati, type DoiraKirish, type DoiraVariant, type TaklifHolat, type TaklifTomon } from '../../api/t2-kompaniya-taklif';

const HOLAT = (x: TaklifHolat): string => x.havola_holat === 'qabul' ? t('Qabul qilindi') : x.havola_holat === 'tekshiruvda' ? t('Tekshiruvda') : x.havola_holat === 'bekor' ? t('Bekor qilingan') : x.muddati_otgan ? t('Muddati tugagan') : t('Kutilmoqda');

export function KompaniyaTaklifKarta({ kompaniyaId, isDirector }: { kompaniyaId: number; isDirector: boolean }) {
  const [royxat, setRoyxat] = useState<TaklifHolat[]>([]);
  const [tomonlar, setTomonlar] = useState<TaklifTomon[]>([]);
  const [tomonId, setTomonId] = useState<number | ''>('');
  const [inn, setInn] = useState('');
  const [nom, setNom] = useState('');
  const [rol, setRol] = useState('Pudratchi');
  const [qabulRol, setQabulRol] = useState('Subpudratchi');
  const [band, setBand] = useState(false);
  const [xato, setXato] = useState('');
  const [yangi, setYangi] = useState<string | null>(null);
  const [nusxa, setNusxa] = useState(false);
  const [doiraRol, setDoiraRol] = useState<TaklifRoli>('zakazchik');
  const [variant, setVariant] = useState<DoiraVariant | null>(null);
  const [variantRol, setVariantRol] = useState<TaklifRoli | null>(null); // ro'yxat qaysi rol uchun kelgan: almashayotganda eski ro'yxat bilan yuborilmaydi
  const [formaN, setFormaN] = useState(0);

  async function yukla() {
    const [a, b] = await Promise.all([takliflarRoyxati(kompaniyaId), taklifTomonlari(kompaniyaId)]);
    if (a.ok) setRoyxat(a.natija); else setXato(a.error);
    if (b.ok) setTomonlar(b.natija.filter((x) => !x.taklif_bor));
  }
  useEffect(() => { if (isDirector) void yukla(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [kompaniyaId, isDirector]);
  useEffect(() => {
    if (!isDirector) return undefined;
    let tirik = true;
    void doiraVariantOl(kompaniyaId, doiraRol).then((r) => { if (tirik) { setVariant(r.ok ? r.natija : null); setVariantRol(doiraRol); } });
    return () => { tirik = false; };
  }, [kompaniyaId, isDirector, doiraRol, formaN]);
  if (!isDirector) return null;

  async function ochish(aloqaId: number, d: DoiraKirish) {
    setBand(true); setXato(''); const r = await hamkorgaDoiraOch(kompaniyaId, aloqaId, d); setBand(false);
    if (!r.ok) { setXato(r.error); return; }
    toast(t('Hamkorga ochildi'), 'ok'); setFormaN((x) => x + 1);
  }
  async function yarat(y?: TaklifYuki) {
    setBand(true); setXato(''); setYangi(null);
    const r = await taklifYarat(kompaniyaId, y ?? (tomonId ? { shartnoma_tomon_id: Number(tomonId), taklif_rol: rol } : { inn: inn || undefined, nom, taklif_rol: rol, qabul_rol: qabulRol }));
    setBand(false);
    if (!r.ok) { setXato(r.error); return; }
    setYangi(r.natija.havola ?? null); setNusxa(false); setTomonId(''); setInn(''); setNom(''); setFormaN((x) => x + 1);
    await yukla();
  }
  async function bekor(id: number) { const r = await taklifBekor(kompaniyaId, id); if (!r.ok) setXato(r.error); await yukla(); }

  return (
    <section className="fz-card p-4" aria-label={t('Tashqi kompaniyani taklif qilish')}>
      <h3 className="fz-panel__h"><Link2 size={14} /> {t('Tashqi kompaniyani taklif qilish')}</h3>
      {variant ? <TaklifDoiraForma key={formaN} variant={variant} rol={doiraRol} setRol={setDoiraRol} tomonlar={tomonlar} boshNom={nom} boshInn={inn} band={band || variantRol !== doiraRol} onTaklif={(y) => void yarat(y)} onOchish={(a, d) => void ochish(a, d)} /> : <>
      <p className="text-[12.5px] text-text-dim">{t('Shartnomadagi tomonga bir martalik havola yuboring: u o‘z kompaniyasini ochadi, tomon avtomatik ulanadi. Sizning kompaniyangizda unga hech qanday huquq berilmaydi.')}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label className="text-[12.5px] text-text-dim">{t('Shartnoma tomoni')}
          <select aria-label={t('Shartnoma tomoni')} className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={tomonId} onChange={(e) => setTomonId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">{t('— INN / nom bo‘yicha —')}</option>
            {tomonlar.map((x) => <option key={x.id} value={x.id}>{x.nom} · {x.rol}{x.shartnoma_raqam ? ` · ${x.shartnoma_raqam}` : ''}</option>)}
          </select></label>
        <label className="text-[12.5px] text-text-dim">{t('Sizning rolingiz')}
          <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={rol} maxLength={40} onChange={(e) => setRol(e.target.value)} /></label>
        {!tomonId && <>
          <label className="text-[12.5px] text-text-dim">{t('Tomon nomi')}
            <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={nom} maxLength={200} onChange={(e) => setNom(e.target.value)} /></label>
          <label className="text-[12.5px] text-text-dim">{t('STIR (INN)')}
            <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" inputMode="numeric" value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 9))} /></label>
          <label className="text-[12.5px] text-text-dim">{t('Tomon roli')}
            <input className="mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={qabulRol} maxLength={40} onChange={(e) => setQabulRol(e.target.value)} /></label>
        </>}
      </div>
      <button type="button" className="tugma tugma-asosiy mt-2" disabled={band || (!tomonId && nom.trim().length < 2) || rol.trim().length < 2} onClick={() => void yarat()}>
        {band ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} {t('Havola yaratish')}</button>
      </>}
      {xato && <p role="alert" className="mt-2 text-sm text-rose-400">{xato}</p>}
      {yangi && <div role="status" className="mt-2 rounded-lg border border-border p-2 text-sm">
        <p className="text-text-dim">{t('Havola faqat hozir ko‘rsatiladi (7 kun amal qiladi, bir marta ishlatiladi):')}</p>
        <code className="break-all text-text">{yangi}</code>
        <button type="button" className="tugma ml-2" onClick={() => { void navigator.clipboard?.writeText(yangi); setNusxa(true); }}><Copy size={13} /> {nusxa ? t('Nusxalandi') : t('Nusxalash')}</button>
      </div>}
      {royxat.length > 0 && <ul className="mt-3 divide-y divide-border text-sm">
        {royxat.map((x) => <li key={x.id} className="flex items-center justify-between gap-2 py-1.5">
          <span className="text-text">{x.qabul_kompaniya_nom ?? x.qabul_nom ?? '—'} <span className="text-text-dim">· {t(taklifRolNomi(x.qabul_rol))}</span></span>
          <span className="flex items-center gap-2"><span className="fz-chip">{HOLAT(x)}</span>
            {(x.havola_holat === 'ochiq' || x.havola_holat === 'tekshiruvda') && <button type="button" aria-label={t('Bekor qilish')} className="tugma" onClick={() => void bekor(x.id)}><X size={13} /></button>}</span>
        </li>)}
      </ul>}
    </section>
  );
}

/**
 * Ta'sir kartasining avtomatik qismi: varaq belgisi (marka-raqam) bo'yicha smetadan topilgan ishlar, bo'lim bo'yicha guruhlangan.
 * Moslik faqat aniq (lib/loyihachi/varaq-mos); belgi yo'q bo'lsa nimani qayerda belgilash aytiladi — soxta 0 ko'rsatilmaydi.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import type { BelgiIshi, BelgiJavobi, BelgiManbasi, RevizyaKorinishi, ToplamKorinishi } from '../../api/t2-loyihachi';
import { loyihaXaritaYoz } from '../../api/t2-loyiha-smeta';
import { bajarilganSoni, type BelgiHolati } from './belgi-holati';
import { inp, tugma } from '../zakazchik/tomon-yordam';

const MANBA_NOMI: Record<BelgiManbasi, string> = { belgi: 'Bo‘lim nomidagi belgi bo‘yicha', xarita: 'PTO shu varaqqa bog‘lagan bo‘lim', miqdor: 'Tasdiqlangan loyiha miqdori bo‘yicha' };

/** Belgisi topilmagan varaq: pudratchi PTO bo'limni shu yerda bog'laydi (mavjud varaq xaritasi — asl smeta o'zgarmaydi). */
function BolimBoglash({ kompaniyaId, obyektId, belgi, bolimlar, onSaqlandi }: { kompaniyaId: number; obyektId: number; belgi: string; bolimlar: BelgiJavobi['bolimlar']; onSaqlandi: () => void }) {
  const [id, setId] = useState<number | ''>('');
  const [band, setBand] = useState(false);
  const saqla = async () => {
    if (id === '') return;
    setBand(true); const x = await loyihaXaritaYoz(kompaniyaId, { obyektId, varaq: belgi, bolimId: id, harakat: 'qosh' }); setBand(false);
    if (!x.ok) { toast(x.error, 'danger'); return; }
    toast(t('Varaq smeta bo‘limiga bog‘landi'), 'ok'); setId(''); onSaqlandi();
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label={t('Smeta bo‘limi')} className={`${inp} min-h-9 max-w-full`} value={id} onChange={(e) => setId(e.target.value ? Number(e.target.value) : '')}>
        <option value="">{t('Bo‘limni qo‘lda tanlang')}</option>{bolimlar.map((b) => <option key={b.id} value={b.id}>{b.nom.slice(0, 90)}</option>)}</select>
      <button type="button" className={tugma} disabled={band || id === ''} onClick={() => void saqla()}>{t('{belgi} ga bog‘lash', { belgi })}</button>
    </div>
  );
}

const Belgilash = ({ belgi, toplam, r, koruvchi }: { belgi: string | null; toplam: ToplamKorinishi; r: RevizyaKorinishi; koruvchi: boolean }) => (
  <>
    <p>{belgi
      ? t('Nima kerak: smeta fayli keyingi yuklanganda bo‘lim nomida «({belgi})» yozilgan bo‘lsin yoki pudratchi PTO shu varaqni smeta bo‘limiga bog‘lasin.', { belgi })
      : t('Nima kerak: reyestrda har varaq alohida, bitta raqam bilan ochilsin (masalan 12 yoki 3.2), «1-5» kabi oraliq emas.')}</p>
    {toplam.egasi && belgi && <Link className="text-accent underline" to={`/admin/murojaatlar?yangi=savol&obyekt=${toplam.obyekt_id}&aloqa=${toplam.aloqa_id}&sarlavha=${encodeURIComponent(t('{varaq} rev. {rev}: varaq qaysi smeta bo‘limiga tegishli?', { varaq: belgi, rev: r.revizya }))}`}>{t('Pudratchidan so‘rash')}</Link>}
    {!toplam.egasi && !koruvchi && <Link className="text-accent underline" to="/admin/loyiha-smeta">{t('«Loyiha ↔ Smeta ↔ Fakt» sahifasi')}</Link>}
  </>
);

export function BelgiIshlari({ kompaniyaId, toplam, r, koruvchi, h, ol, qolda }: {
  kompaniyaId: number; toplam: ToplamKorinishi; r: RevizyaKorinishi; koruvchi: boolean; h: BelgiHolati; ol: () => void;
  /** Qo'lda bog'langan qator id lari — ikki yo'l bilan topilgani belgilanadi. */
  qolda: ReadonlySet<number>;
}) {
  const guruhlar = useMemo(() => {
    const g = new Map<string, BelgiIshi[]>();
    if (h.tur === 'bor') for (const q of h.d.qatorlar) { const k = q.bolim ?? ''; g.set(k, [...(g.get(k) ?? []), q]); }
    return [...g];
  }, [h]);
  const ogoh = 'space-y-1 rounded border border-dashed border-warn px-2 py-1.5';
  return (
    <div className="space-y-1" data-testid="belgi-ishlari">
      <div className="font-semibold">{t('Varaq belgisi bo‘yicha topilgan ishlar')}{h.tur === 'bor' ? ` (${h.belgi}): ${h.d.jami}` : ''}</div>
      {h.tur === 'yuklanmoqda' && <p className="text-text-dim">{t('Yuklanmoqda…')}</p>}
      {h.tur === 'server_yoq' && <p className="text-text-dim">{t('Ishlarni varaq belgisi bo‘yicha topish server yangilanishini kutyapti.')}</p>}
      {h.tur === 'xato' && <p role="status" className="text-danger">{h.matn} <button type="button" className="underline" onClick={ol}>{t('Qayta urinish')}</button></p>}
      {h.tur === 'belgisiz' && <div className={ogoh}><p className="font-semibold">{t('«{varaq}» bitta aniq varaq belgisi emas — ishlar avtomatik topilmaydi.', { varaq: `${toplam.marka}-${toplam.varaq}` })}</p><Belgilash belgi={null} toplam={toplam} r={r} koruvchi={koruvchi} /></div>}
      {h.tur === 'yopiq' && <p className={ogoh}>{toplam.egasi || koruvchi
        ? t('Ishlar soni noma’lum: pudratchi obyekt holatini sizga ochmagan yoki bu varaqni hali olmagan.')
        : t('Ishlar soni noma’lum: bu chizma sizning smetangizdagi obyektga ochilmagan.')}</p>}
      {h.tur === 'bor' && h.d.jami === 0 && (
        <div className={ogoh}>
          <p className="font-semibold">{t('Smetada «{belgi}» belgisi topilmadi — ta’sir qilgan ishlar noma’lum.', { belgi: h.belgi })}</p>
          <Belgilash belgi={h.belgi} toplam={toplam} r={r} koruvchi={koruvchi} />
          {h.d.oz_obyekt && !koruvchi && h.d.bolimlar.length > 0 && <BolimBoglash kompaniyaId={kompaniyaId} obyektId={toplam.obyekt_id} belgi={h.belgi} bolimlar={h.d.bolimlar} onSaqlandi={ol} />}
        </div>)}
      {h.tur === 'bor' && h.d.jami! > 0 && <>
        {!h.d.fakt_ochiq && <p className="text-warn">{t('Bajarilgan hajm sizga ochilmagan (pudratchi «fakt» ruxsatini bermagan).')}</p>}
        {h.d.jami! > h.d.qatorlar.length && <p className="text-warn">{t('Birinchi {n} ta ish ko‘rsatildi, jami {jami} ta.', { n: h.d.qatorlar.length, jami: h.d.jami! })}</p>}
        {guruhlar.map(([bolim, ishlar]) => (
          <details key={bolim} className="rounded border border-border px-2 py-1" open={guruhlar.length <= 3}>
            <summary className="cursor-pointer font-semibold">{bolim || t('Bo‘limsiz')} — {t('{n} ta ish', { n: ishlar.length })}{h.d.fakt_ochiq ? `, ${t('bajarilgani {n} ta', { n: bajarilganSoni(ishlar) })}` : ''}</summary>
            <ul className="mt-1 space-y-1">{ishlar.map((q) => (
              <li key={q.qator_id} className="flex flex-wrap items-center gap-2 border-t border-border py-1">
                {h.d.oz_obyekt && !koruvchi ? <Link className="text-accent underline" to={`/admin/holat/${toplam.obyekt_id}?panel=smeta`}>{[q.kod, q.nom].filter(Boolean).join(' ') || `#${q.qator_id}`}</Link> : <span>{[q.kod, q.nom].filter(Boolean).join(' ') || `#${q.qator_id}`}</span>}
                {h.d.fakt_ochiq && <b>{q.fakt_hajm == null ? t('Fakt yo‘q') : t('Bajarilgan: {hajm}', { hajm: `${Number(q.fakt_hajm).toLocaleString('ru-RU')} ${q.birlik ?? ''}` })}</b>}
                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px]">{t(MANBA_NOMI[q.manba])}</span>
                {qolda.has(q.qator_id) && <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px]">{t('qo‘lda ham bog‘langan')}</span>}
              </li>))}</ul>
          </details>))}
      </>}
    </div>
  );
}

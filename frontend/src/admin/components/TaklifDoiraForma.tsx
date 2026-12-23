/**
 * TaklifDoiraForma.tsx — tomonni ANIQ obyekt yoki shartnomaga taklif qilish: kim → qaysi ish → nimani ko'radi → havola.
 * Nima ochilishini server belgilaydi (rol shabloni); bu forma faqat tanlovni yuboradi. Hamkor allaqachon ulangan bo'lsa — yangi havola emas,
 * o'sha hamkorga obyekt ochiladi. Obyektlar oddiy ro'yxatda (umumiy iyerarxiya daraxti alohida ishda tayyorlanmoqda).
 */
import { useMemo, useState } from 'react';
import { Link2, Loader2, Search } from 'lucide-react';
import { t } from '../../i18n/til';
import { ResursRoyxati } from '../../kirish/TaklifDoirasi';
import type { DoiraKirish, DoiraVariant, TaklifTomon } from '../../api/t2-kompaniya-taklif';
import { TAKLIF_ROLLARI, type TaklifRoli } from './taklif-rollari';

export type TaklifYuki = { shartnoma_tomon_id?: number; inn?: string; nom?: string; taklif_rol: string; qabul_rol: string } & DoiraKirish;
const inp = 'mt-1 w-full rounded-lg border border-border bg-bg p-2 text-sm text-text';

export function TaklifDoiraForma({ variant, rol, setRol, tomonlar, band, boshNom = '', boshInn = '', onTaklif, onOchish }: {
  variant: DoiraVariant; rol: TaklifRoli; setRol: (r: TaklifRoli) => void; tomonlar: readonly TaklifTomon[]; band: boolean;
  /** Ro'yxat kelguncha eski formaga yozilgan nom va STIR yo'qolmasin. */
  boshNom?: string; boshInn?: string;
  onTaklif: (y: TaklifYuki) => void; onOchish: (aloqaId: number, d: DoiraKirish) => void;
}) {
  const [kim, setKim] = useState(''); // '' — yangi; 'h:ID' — ulangan hamkor; 't:ID' — shartnoma tomoni
  const [nom, setNom] = useState(boshNom);
  const [inn, setInn] = useState(boshInn);
  const [tur, setTur] = useState<'obyekt' | 'shartnoma'>('obyekt');
  const [tanlangan, setTanlangan] = useState<ReadonlySet<number>>(new Set());
  const [shartnoma, setShartnoma] = useState<number | ''>('');
  const [qidiruv, setQidiruv] = useState('');
  const obyektlar = useMemo(() => [
    ...variant.ochilgan.map((o) => ({ id: o.id, nom: o.nom, sub: o.ega ? t('{nom} qurmoqda', { nom: o.ega }) : '' })),
    ...variant.obyektlar.map((o) => ({ id: o.id, nom: o.nom, sub: [o.loyiha, o.shartnoma].filter(Boolean).join(' · ') })),
  ], [variant]);
  const korinadi = useMemo(() => { const s = qidiruv.trim().toLowerCase(); return s ? obyektlar.filter((o) => `${o.nom} ${o.sub}`.toLowerCase().includes(s)) : obyektlar; }, [obyektlar, qidiruv]);
  const doirali = variant.resurslar.length > 0;
  const hamkorId = kim.startsWith('h:') ? Number(kim.slice(2)) : null;
  const tomonId = kim.startsWith('t:') ? Number(kim.slice(2)) : null;
  // Texnadzorni buyurtmachi o'ziga ochilgan obyektga taklif qilsa — o'z roli «buyurtmachi»; aks holda quruvchi.
  const begonaTanlandi = variant.ochilgan.some((o) => tanlangan.has(o.id));
  const menRol = begonaTanlandi || rol === 'pudratchi' ? 'zakazchik' : 'pudratchi';
  const doira: DoiraKirish | null = !doirali ? {} : tur === 'shartnoma' ? (shartnoma ? { shartnoma_id: shartnoma } : null) : tanlangan.size ? { obyekt_idlar: [...tanlangan] } : null;
  const kimTayyor = hamkorId != null || tomonId != null || nom.trim().length >= 2;
  const almashtir = (id: number) => setTanlangan((x) => { const y = new Set(x); if (y.has(id)) y.delete(id); else y.add(id); return y; });
  const yubor = () => {
    if (!doira) return;
    if (hamkorId != null) onOchish(hamkorId, doira);
    else onTaklif({ ...(tomonId != null ? { shartnoma_tomon_id: tomonId } : { nom: nom.trim(), inn: inn || undefined }), taklif_rol: menRol, qabul_rol: rol, ...doira });
  };
  const sabab = !kimTayyor ? t('Kompaniya nomini yozing yoki ro‘yxatdan tanlang') : !doira ? (tur === 'shartnoma' ? t('Shartnomani tanlang') : t('Kamida bitta obyektni belgilang')) : hamkorId != null && !doirali ? t('Bu hamkor allaqachon ulangan') : '';

  return (
    <div className="mt-2 space-y-4" data-testid="taklif-doira-forma">
      <div>
        <h4 className="m-0 text-[14px] font-semibold text-text">1. {t('Kimni taklif qilasiz?')}</h4>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('Tomon roli')}>
          {TAKLIF_ROLLARI.map((r) => <button key={r.kalit} type="button" aria-pressed={rol === r.kalit} className={`fz-btn fz-btn--sm ${rol === r.kalit ? 'fz-btn--primary' : ''}`} onClick={() => { setRol(r.kalit); setKim(''); setTanlangan(new Set()); setShartnoma(''); }}>{t(r.nom)}</button>)}
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-[12.5px] text-text-dim">{t('Shartnoma tomoni')}
            <select aria-label={t('Shartnoma tomoni')} className={inp} value={kim} onChange={(e) => setKim(e.target.value)}>
              <option value="">{t('Yangi kompaniya')}</option>
              {variant.hamkorlar.length > 0 && <optgroup label={t('Allaqachon ulangan')}>{variant.hamkorlar.map((h) => <option key={h.aloqa_id} value={`h:${h.aloqa_id}`}>{h.nom}</option>)}</optgroup>}
              {tomonlar.length > 0 && <optgroup label={t('Shartnomalardagi tomonlar')}>{tomonlar.map((x) => <option key={x.id} value={`t:${x.id}`}>{x.nom} · {x.rol}{x.shartnoma_raqam ? ` · ${x.shartnoma_raqam}` : ''}</option>)}</optgroup>}
            </select></label>
          {kim === '' && <>
            <label className="text-[12.5px] text-text-dim">{t('Tomon nomi')}<input className={inp} value={nom} maxLength={200} onChange={(e) => setNom(e.target.value)} /></label>
            <label className="text-[12.5px] text-text-dim">{t('STIR (ixtiyoriy)')}<input className={inp} inputMode="numeric" value={inn} onChange={(e) => setInn(e.target.value.replace(/\D/g, '').slice(0, 9))} /></label></>}
        </div>
      </div>

      {doirali ? <div>
        <h4 className="m-0 text-[14px] font-semibold text-text">2. {t('Qaysi ish uchun?')}</h4>
        {variant.shartnomalar.length > 0 && <div className="mt-2 inline-flex gap-1" role="group" aria-label={t('Doira turi')}>
          <button type="button" aria-pressed={tur === 'obyekt'} className={`fz-btn fz-btn--sm ${tur === 'obyekt' ? 'fz-btn--primary' : ''}`} onClick={() => setTur('obyekt')}>{t('Obyektlar')}</button>
          <button type="button" aria-pressed={tur === 'shartnoma'} className={`fz-btn fz-btn--sm ${tur === 'shartnoma' ? 'fz-btn--primary' : ''}`} onClick={() => setTur('shartnoma')}>{t('Butun shartnoma')}</button></div>}
        {tur === 'shartnoma' ? <label className="mt-2 block text-[12.5px] text-text-dim">{t('Shartnoma')}
          <select className={inp} value={shartnoma} onChange={(e) => setShartnoma(e.target.value ? Number(e.target.value) : '')}>
            <option value="">{t('— tanlang —')}</option>{variant.shartnomalar.map((s) => <option key={s.id} value={s.id}>{[s.raqam, s.nom].filter(Boolean).join(' · ')} ({t('{n} obyekt', { n: s.obyekt_soni })})</option>)}</select></label>
          : obyektlar.length === 0 ? <p className="mt-2 text-[13px] text-text-dim">{t('Faol obyekt yo‘q. Avval obyekt oching.')}</p> : <>
            {obyektlar.length > 8 && <label className="mt-2 flex items-center gap-2 text-text-dim"><Search size={14} aria-hidden="true" /><input type="search" className="w-full rounded-lg border border-border bg-bg p-2 text-sm text-text" value={qidiruv} aria-label={t('Obyektni qidirish')} placeholder={t('Obyektni qidirish')} onChange={(e) => setQidiruv(e.target.value)} /></label>}
            <ul className="mt-2 max-h-60 list-none divide-y divide-border overflow-auto rounded-lg border border-border p-0">{korinadi.map((o) => (
              <li key={o.id}><label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-surface-3"><input type="checkbox" className="mt-1" checked={tanlangan.has(o.id)} onChange={() => almashtir(o.id)} />
                <span className="min-w-0"><span className="block text-[14px] text-text">{o.nom}</span>{o.sub && <span className="block text-[12px] text-text-dim">{o.sub}</span>}</span></label></li>))}</ul></>}
      </div> : <p className="fz-note">{t('Bu tomonga obyekt ochilmaydi: u faqat o‘ziga yuborilgan buyurtma va hujjatlarni ko‘radi.')}</p>}

      {doirali && <div>
        <h4 className="m-0 text-[14px] font-semibold text-text">3. {t('U nimani ko‘radi')}</h4>
        <div className="mt-1.5">{begonaTanlandi ? <p className="m-0 text-[13px] text-text">{t('Shu obyekt bo‘yicha F-2 va АОСР unga ham boradi. U texnik qaror beradi, yakuniy qabul sizda qoladi.')}</p> : <ResursRoyxati resurslar={variant.resurslar} />}</div>
        <p className="m-0 mt-1.5 text-[12px] text-text-dim">{t('Boshqa obyektlar, tannarx va foydangiz ko‘rinmaydi. Ruxsatni istalgan payt qaytarib olasiz.')}</p>
      </div>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="fz-btn fz-btn--primary" disabled={band || !!sabab} onClick={yubor}>{band ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />} {hamkorId != null ? t('Hamkorga ochish') : t('Havola yaratish')}</button>
        {sabab && <span className="text-[12.5px] text-text-dim">{sabab}</span>}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, FileText, LoaderCircle, RotateCcw, Search } from 'lucide-react';
import { t, raqamFormatla } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { yangiOperationId } from '../../api/supabase';
import { omborTuzat } from '../../api/t2-ombor';
import { omborHujjatBogla, omborQabullar, type OmborQabul } from '../../api/t2-ombor-zayavka';
import { aslFaylSaqla } from '../../api/t2-asl-fayl';
import { hujjatYuklabOlishUrl } from '../../api/t2-hujjat-canonical';
import { BoshYuza, SkeletKartalar } from '../../umumiy/ui/Yuza';
import { omborXatoMatni } from './ombor-xato';
import { OmborVaraq } from './OmborVaraq';

/**
 * Qabul qilingan yuklar: topish, asl hujjatini ochish, xato qabulni bekor qilish.
 * Bekor qilish — mavjud `tuzat` amali (warehouse.write): asl qator o'z joyida qoladi, yoniga sababi bilan teskari yozuv qo'shiladi.
 */
const SAHIFA = 30;
const BEKOR_MANBA = new Set(['ombor_prixod_v1', 'ombor_prixod_sinxron_v1', 'c11_warehouse_receipt_v1']);
const n = (v: number) => raqamFormatla(v, { maximumFractionDigits: 3 });

export function OmborQabullar({ kompaniyaId, skladId, yozishMumkin, yangilash, onOzgardi }: { kompaniyaId: number; skladId: number; yozishMumkin: boolean; yangilash: number; onOzgardi: () => void }) {
  const [qidir, setQidir] = useState(''); const [soni, setSoni] = useState(SAHIFA);
  const [data, setData] = useState<{ jami: number; qatorlar: OmborQabul[] } | null>(null); const [xato, setXato] = useState<string | null>(null);
  const [ochiq, setOchiq] = useState<OmborQabul | null>(null);
  const avlod = useRef(0);
  const yukla = useCallback(async () => {
    const g = ++avlod.current;
    const r = await omborQabullar(kompaniyaId, skladId, { qidir: qidir.trim() || undefined, limit: soni, offset: 0 });
    if (g !== avlod.current) return;
    if (r.ok) { setData(r); setXato(null); setOchiq((o) => (o ? r.qatorlar.find((x) => x.id === o.id) ?? o : o)); }
    else { setData(null); setXato(omborXatoMatni(r.code)); }
  }, [kompaniyaId, skladId, qidir, soni]);
  useEffect(() => { const id = setTimeout(() => void yukla(), qidir ? 250 : 0); return () => clearTimeout(id); }, [yukla, qidir, yangilash]);

  return (
    <section className="flex flex-col gap-3" aria-label={t('Qabul qilinganlar')} data-testid="ombor-qabullar">
      <h2 className="dz-sarlavha">{t('Qabul qilinganlar')}</h2>
      <label className="relative block"><Search size={18} className="absolute left-4 top-[17px] text-text-mute" aria-hidden="true" />
        <input type="search" className="dz-maydon" style={{ paddingLeft: 44 }} value={qidir} onChange={(e) => { setQidir(e.target.value); setSoni(SAHIFA); }} placeholder={t('Material nomi')} aria-label={t('Qabul qilingan materialni qidirish')} /></label>
      {xato && <p role="alert" className="dz-matn text-danger">{xato}</p>}
      {!data && !xato && <SkeletKartalar soni={2} matn={t('Yuklanmoqda…')} />}
      {data && data.qatorlar.length === 0 && <BoshYuza matn={<p className="dz-sarlavha">{qidir ? t('Bunday material qabul qilinmagan.') : t('Bu omborga hali yuk qabul qilinmagan.')}</p>} />}
      {data && data.qatorlar.length > 0 && <div className="dz-karta"><ul className="dz-royxat">{data.qatorlar.map((q) => (
        <li key={q.id}><button type="button" className="dz-qator w-full border-0 bg-transparent text-left text-text" onClick={() => setOchiq(q)}>
          <span className="dz-qator__o"><span className={`dz-matn block break-words font-medium ${q.bekorId != null ? 'line-through opacity-60' : ''}`}>{q.nomi}</span>
            <span className="dz-izoh block">{[q.sana, q.postavshik].filter(Boolean).join(' · ')}</span></span>
          {q.bekorId != null ? <span className="dz-belgi dz-belgi--danger">{t('Bekor')}</span> : q.hujjatId != null && <span className="dz-belgi" title={t('Asl hujjat bor')}><FileText aria-hidden="true" /><span className="sr-only">{t('Asl hujjat bor')}</span></span>}
          <b className="shrink-0 tabular-nums">{n(q.miqdor)} <span className="dz-izoh">{q.birligi}</span></b>
        </button></li>))}</ul></div>}
      {data && data.jami > data.qatorlar.length && <button type="button" className="dz-btn dz-btn--kichik self-start" onClick={() => setSoni((x) => Math.min(500, x + SAHIFA))}>{t('Yana ko‘rsatish')}</button>}
      {ochiq && <QabulOynasi key={ochiq.id} kompaniyaId={kompaniyaId} skladId={skladId} q={ochiq} yozishMumkin={yozishMumkin} yop={() => setOchiq(null)} ozgardi={() => { void yukla(); onOzgardi(); }} />}
    </section>
  );
}

function QabulOynasi({ kompaniyaId, skladId, q, yozishMumkin, yop, ozgardi }: { kompaniyaId: number; skladId: number; q: OmborQabul; yozishMumkin: boolean; yop: () => void; ozgardi: () => void }) {
  const [bekor, setBekor] = useState(false); const [sabab, setSabab] = useState('');
  const [band, setBand] = useState(false); const [xato, setXato] = useState<string | null>(null);
  const [hujjatId, setHujjatId] = useState(q.hujjatId);
  const op = useRef(yangiOperationId());
  const bekorMumkin = yozishMumkin && q.bekorId == null && BEKOR_MANBA.has(q.manba);

  const bekorQil = async () => {
    if (band || !sabab.trim()) return;
    setBand(true); setXato(null);
    const r = await omborTuzat(kompaniyaId, skladId, { harakat_id: q.id, yangi: null, sabab: sabab.trim(), operation_id: op.current });
    setBand(false);
    if (!r.ok) { setXato(r.code === 'QOLDIQ_YETMAYDI' ? t('Bu material allaqachon berilgan: qabulni bekor qilsangiz, qoldiq minusga tushadi.') : omborXatoMatni(r.code)); return; }
    toast(t('Qabul bekor qilindi, asl yozuv saqlandi.'), 'ok'); yop(); ozgardi();
  };
  const suratBiriktir = async (f: File | undefined) => {
    if (!f || band) return;
    setBand(true); setXato(null);
    const s = await aslFaylSaqla(f, { kompaniyaId, turi: 'asl_boshqa' });
    if (!s.ok) { setBand(false); setXato(t('Hujjat saqlanmadi: {x}', { x: s.xato })); return; }
    const r = await omborHujjatBogla(kompaniyaId, skladId, s.documentId, [q.id]);
    setBand(false);
    if (!r.ok) { setXato(r.code === 'MIGRATSIYA_YOQ' ? t('Hujjatni kirimga bog‘lash bu bazada hali yoqilmagan.') : omborXatoMatni(r.code)); return; }
    setHujjatId(s.documentId); toast(t('Hujjat biriktirildi.'), 'ok'); ozgardi();
  };

  return (
    <OmborVaraq sarlavha={q.nomi} yop={yop} band={band} amal={<>
      {xato && <p role="alert" className="dz-matn text-danger">{xato}</p>}
      {bekor
        ? <button type="button" className="dz-btn dz-btn--asosiy dz-btn--katta dz-btn--keng" disabled={band || !sabab.trim()} onClick={() => void bekorQil()}>{band ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}{t('Qabulni bekor qilish')}</button>
        : <>
          {hujjatId != null && <a className="dz-btn dz-btn--asosiy dz-btn--katta dz-btn--keng" href={hujjatYuklabOlishUrl(hujjatId) + '&korish=1'} target="_blank" rel="noreferrer"><FileText aria-hidden="true" />{t('Asl hujjatni ochish')}</a>}
          {hujjatId == null && yozishMumkin && <label className={`dz-foto ${band ? 'opacity-60' : ''}`}>{band ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Camera aria-hidden="true" />}{t('Nakladnoy suratini biriktirish')}
            <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={band} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void suratBiriktir(f); }} /></label>}
          {bekorMumkin && <button type="button" className="dz-havola justify-center" disabled={band} onClick={() => setBekor(true)}>{t('Xato yozilgan, bekor qilish')}</button>}
        </>}</>}>
      <p className="text-[28px] font-bold leading-[34px] tabular-nums" style={{ margin: 0 }}>{n(q.miqdor)} <span className="dz-izoh">{q.birligi}</span></p>
      <p className="dz-matn">{[q.sana, q.postavshik ?? t('yetkazuvchi yozilmagan'), q.hujjatRaqami].filter(Boolean).join(' · ')}</p>
      {q.bekorId != null && <p className="dz-matn text-danger">{q.bekorSabab ? t('Bekor qilingan. Sabab: {s}', { s: q.bekorSabab }) : t('Bekor qilingan.')}</p>}
      {hujjatId == null && !bekor && <p className="dz-izoh">{t('Asl hujjat biriktirilmagan.')}</p>}
      {bekor && <label className="flex flex-col gap-2"><span className="dz-matn">{t('Nega bekor qilyapsiz?')}</span>
        <input className="dz-maydon" value={sabab} maxLength={500} autoFocus disabled={band} onChange={(e) => { setSabab(e.target.value); op.current = yangiOperationId(); }} placeholder={t('Masalan: ikki marta yozilgan')} />
        <span className="dz-izoh">{t('Asl yozuv o‘chmaydi: yoniga teskari yozuv va sababi qo‘shiladi.')}</span></label>}
    </OmborVaraq>
  );
}

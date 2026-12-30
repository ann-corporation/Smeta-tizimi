/** Protokol fayli (ikki forma uchun bitta): telefon kamerasi yoki tayyor fayl. Surat o'qiladigan o'lchamga siqiladi, tanlangani ko'rinib turadi. */
import { useState, type ReactNode } from 'react';
import { Camera, FileText, X } from 'lucide-react';
import { fotoSiq } from '../../lib/usta/foto-siq';
import { t } from '../../i18n/til';
import { MaydonXato } from './holat';

/** Hujjat surati: matn o'qilishi kerak, shuning uchun obyekt fotosidan (1280) kattaroq. */
const EN_KATTA = 2000; const SIFAT = 0.8;

export function ProtokolFayli({ fayllar, setFayllar, xato, mavjud, yon }: { fayllar: File[]; setFayllar: (f: File[]) => void; xato?: string; mavjud?: ReactNode; yon?: ReactNode }) {
  const [band, setBand] = useState(false);
  const surat = async (f: File | undefined) => {
    if (!f) return;
    setBand(true);
    const b = await fotoSiq(f, EN_KATTA, SIFAT);
    setBand(false);
    setFayllar([...fayllar, b instanceof File ? b : new File([b], `protokol-${fayllar.length + 1}.jpg`, { type: b.type || 'image/jpeg' })]);
  };
  return (
    <div className="space-y-2">
      <div className="text-xs font-semibold">{t('Protokol fayli (PDF / skan)')}</div>
      <p className="m-0 text-[11px] text-text-dim">{t('Kub natijalari kiritilgan bo‘lsa fayl ixtiyoriy: protokol shu ma’lumotdan PDF qilib yaratiladi.')}</p>
      {mavjud}
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" multiple accept=".pdf,image/*" className="block min-w-0 max-w-full text-xs" aria-label={t('Protokol fayli')} onChange={(e) => setFayllar(Array.from(e.target.files ?? []))} />{yon}
        <label className="fz-btn order-first min-h-[48px] cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-accent"><Camera size={18} aria-hidden="true" />{band ? t('Tayyorlanmoqda…') : t('Suratga olish')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t('Protokol surati')} disabled={band} onChange={(e) => { void surat(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      {fayllar.length > 0 && <ul className="m-0 list-none space-y-1 p-0" data-testid="tanlangan-fayllar">{fayllar.map((f, i) => (
        <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded border border-border px-2 text-xs"><FileText size={14} className="shrink-0" aria-hidden="true" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center text-text-dim" aria-label={t('Faylni olib tashlash')} onClick={() => setFayllar(fayllar.filter((_, j) => j !== i))}><X size={16} aria-hidden="true" /></button></li>))}</ul>}
      <MaydonXato kalit="fayl" matn={xato} />
    </div>
  );
}

/** Telefonda saqlangan qoralama tiklangani: odam nima ko'rayotganini biladi va xohlasa boshidan boshlaydi. */
export function QoralamaBelgisi({ tashla }: { tashla: () => void }) {
  return (
    <div className="fz-note flex flex-wrap items-center justify-between gap-2" role="status" data-testid="qoralama-tiklandi">
      <span>{t('Telefonda saqlangan qoralama tiklandi. Hali yuborilmagan.')}</span>
      <button type="button" className="fz-btn min-h-[44px]" onClick={tashla}>{t('Boshidan boshlash')}</button>
    </div>
  );
}

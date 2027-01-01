/** Protokol fayli (ikki forma uchun bitta): tanlash va asl faylni R2 ga saqlash. Telefon kamerasi yoki tayyor fayl; surat o'qiladigan o'lchamga siqiladi, tanlangani ko'rinib turadi. */
import { useState, type ReactNode } from 'react';
import { Camera, FileText, X } from 'lucide-react';
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { fotoSiq } from '../../lib/usta/foto-siq';
import { t } from '../../i18n/til';
import { MaydonXato } from './holat';

/** Hujjat surati: matn o'qilishi kerak, shuning uchun obyekt fotosidan (1280) kattaroq. */
const EN_KATTA = 2000; const SIFAT = 0.8;
/** Server bitta protokolga shuncha varaq qabul qiladi (/api/laboratoriya). */
const VARAQ_CHEGARA = 10;

/** Yuborishdan oldin varaqni ochib tekshirish (fayl hali telefonda). */
const och = (f: File) => { const u = URL.createObjectURL(f); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60_000); };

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
      <p className="m-0 text-[11px] text-text-dim">{t('Protokol bir necha varaq bo‘lsa hammasini shu tartibda qo‘shing.')}</p>
      {mavjud}
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" multiple accept=".pdf,image/*" className="block min-w-0 max-w-full text-xs" aria-label={t('Protokol fayli')} onChange={(e) => { const yangi = Array.from(e.target.files ?? []); e.target.value = ''; if (yangi.length) setFayllar([...fayllar, ...yangi]); }} />{yon}
        <label className="fz-btn order-first min-h-[48px] cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-accent"><Camera size={18} aria-hidden="true" />{band ? t('Tayyorlanmoqda…') : t('Suratga olish')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t('Protokol surati')} disabled={band} onChange={(e) => { void surat(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
      {fayllar.length > 0 && <ul className="m-0 list-none space-y-1 p-0" data-testid="tanlangan-fayllar">{fayllar.map((f, i) => (
        <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded border border-border px-2 text-xs"><FileText size={14} className="shrink-0" aria-hidden="true" />{fayllar.length > 1 && <span className="shrink-0 text-text-dim">{t('{n}-varaq', { n: i + 1 })}</span>}
          <button type="button" className="min-h-[44px] min-w-0 flex-1 truncate text-left text-accent underline" onClick={() => och(f)}>{f.name}</button>
          <button type="button" className="grid h-11 w-11 shrink-0 place-items-center text-text-dim" aria-label={t('Faylni olib tashlash')} onClick={() => setFayllar(fayllar.filter((_, j) => j !== i))}><X size={16} aria-hidden="true" /></button></li>))}</ul>}
      <MaydonXato kalit="fayl" matn={fayllar.length > VARAQ_CHEGARA ? t('Bitta protokolga ko‘pi bilan {n} ta varaq. Ortig‘ini bitta PDF qilib qo‘shing.', { n: VARAQ_CHEGARA }) : xato} />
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

/** Yuborishda chaqiriladi. Yuborish qayta bosilsa yuklanib bo'lgan fayl ikkinchi marta yuklanmaydi. */
const yuklangan = new WeakMap<File, Map<number, number>>();

type YuklashNatijasi = { ok: true; idlar: number[] } | { ok: false; xato: string; tarmoq: boolean };
export async function protokolFayllariniYukla(kompaniyaId: number, fayllar: readonly (File | null)[]): Promise<YuklashNatijasi> {
  if (!fayllar.length) return { ok: true, idlar: [] };
  if (fayllar.length > VARAQ_CHEGARA) return { ok: false, xato: t('Bitta protokolga ko‘pi bilan {n} ta varaq. Ortig‘ini bitta PDF qilib qo‘shing.', { n: VARAQ_CHEGARA }), tarmoq: false };
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) return { ok: false, xato: lr.error || t('Fayl uchun loyiha topilmadi'), tarmoq: !navigator.onLine || /fetch|network|tarmoq/i.test(lr.error ?? '') };
  const idlar: number[] = [];
  for (const file of fayllar) {
    if (!file) return { ok: false, xato: t('Protokol fayli yaratilmadi — faylni (PDF / skan) biriktiring'), tarmoq: false };
    const bor = yuklangan.get(file)?.get(kompaniyaId);
    if (bor != null) { idlar.push(bor); continue; }
    const u = await hujjatYukla({ file, kompaniyaId, loyihaId: lr.id, documentType: 'lab_protokol' });
    if (!u.ok) return { ok: false, xato: u.xato || t('Fayl yuklanmadi'), tarmoq: u.code === 'NETWORK' };
    yuklangan.set(file, new Map([[kompaniyaId, u.data.document_id]]));
    idlar.push(u.data.document_id);
  }
  return { ok: true, idlar };
}

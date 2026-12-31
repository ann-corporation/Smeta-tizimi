/** Asbob holati fotosi: tanlash va asl faylni saqlash (R2 + hujjatlar reestri, hujjatYukla). Asbob yozuviga faqat hujjat raqami boradi. */
import { Camera, X } from 'lucide-react';
import { t } from '../../i18n/til';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';

/** Holat fotosi avval hujjatlar reestriga tushadi, asbob yozuvi uning raqamini oladi. */
export async function asbobFotoYukla(fayl: File, p: { kompaniyaId: number; obyektId: number | null }): Promise<{ ok: true; id: number } | { ok: false; xato: string }> {
  const r = await hujjatYukla({ file: fayl, kompaniyaId: p.kompaniyaId, obyektId: p.obyektId, documentType: 'hujjat' });
  return r.ok ? { ok: true, id: r.data.document_id } : { ok: false, xato: r.xato || t('Foto yuklanmadi') };
}

/** Asbob holati fotosi: telefonda kamera ochiladi, ixtiyoriy. */
export function AsbobFoto({ fayl, band, onFayl }: { fayl: File | null; band: boolean; onFayl: (f: File | null) => void }) {
  return <div className="flex min-w-0 items-center gap-2 text-[13px]">
    <label className="fz-btn min-h-[48px] cursor-pointer"><Camera size={16} aria-hidden="true" />{fayl ? t('Boshqa foto') : t('Foto olish (ixtiyoriy)')}
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={band} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFayl(f); e.target.value = ''; }} /></label>
    {fayl && <><span className="min-w-0 flex-1 truncate" data-testid="asbob-foto">{fayl.name}</span>
      <button type="button" className="fz-btn fz-btn--icon min-h-[44px] min-w-[44px]" aria-label={t('Fotoni olib tashlash')} disabled={band} onClick={() => onFayl(null)}><X size={16} /></button></>}
  </div>;
}

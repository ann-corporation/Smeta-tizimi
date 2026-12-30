/** Protokol fayllarini yuklash (ikki forma uchun bitta). Yuborish qayta bosilsa yuklanib bo'lgan fayl ikkinchi marta yuklanmaydi. */
import { sbLoyihaUmumiy } from '../../api/t2-loyiha';
import { hujjatYukla } from '../../api/t2-hujjat-canonical';
import { t } from '../../i18n/til';

const yuklangan = new WeakMap<File, Map<number, number>>();

export async function protokolFayllariniYukla(kompaniyaId: number, fayllar: ReadonlyArray<File | null>): Promise<{ ok: true; idlar: number[] } | { ok: false; xato: string; tarmoq: boolean }> {
  if (!fayllar.length) return { ok: true, idlar: [] };
  const lr = await sbLoyihaUmumiy(kompaniyaId);
  if (!lr.ok || !lr.id) return { ok: false, xato: lr.error || t('Fayl uchun loyiha topilmadi'), tarmoq: typeof navigator !== 'undefined' && !navigator.onLine };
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

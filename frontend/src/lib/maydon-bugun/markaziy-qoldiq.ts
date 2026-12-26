/**
 * Markaziy ombor(lar) qoldig'i — omborchi ko'radigan AYNAN o'sha manba (/api/ombor-buyruq «qoldiq»). Obyekt yozuvlari bilan QO'SHILMAYDI:
 * bular ikki alohida doira (ombordagi mol va obyektga yozilgan mol). Ruxsat yo'q yoki o'qilmasa — null (noma'lum, 0 emas).
 */
import { omborKontekst, omborQoldiq } from '../../api/t2-ombor';
import { matKalit } from '../m29';

export async function markaziyQoldiqOl(kompaniyaId: number): Promise<Map<string, number> | null> {
  try {
    const k = await omborKontekst();
    if (!k.ok || !Array.isArray(k.omborlar)) return null;
    const omborlar = k.omborlar.filter((o) => o.kompaniya_id === kompaniyaId);
    if (!omborlar.length) return null;
    const m = new Map<string, number>();
    for (const o of omborlar) {
      for (let offset = 0; offset < 5000;) {
        const r = await omborQoldiq(kompaniyaId, o.id, {}, 200, offset);
        if (!r.ok || !Array.isArray(r.qatorlar)) return null;
        for (const g of r.qatorlar) { const key = matKalit(g.nomi, g.birligi); m.set(key, (m.get(key) ?? 0) + g.qoldiq); }
        offset += r.qatorlar.length;
        if (!r.qatorlar.length || offset >= r.jami) break;
      }
    }
    return m;
  } catch { return null; }
}

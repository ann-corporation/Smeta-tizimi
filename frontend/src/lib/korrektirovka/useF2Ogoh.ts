import { useEffect, useState } from 'react';
import { f2OgohOl, type F2OgohJavob } from '../../api/t2-korrektirovka';

/** Tanlangan qoralama F-2 uchun server ogohlantirishlari. `null` — hali yo'q yoki bu bazada yoqilmagan. */
export function useF2Ogoh(kompaniyaId: number | null, obyektId: number, aktId: number | null, versiya?: number | null) {
  const [d, setD] = useState<{ aktId: number; natija: F2OgohJavob | null; xato: string | null } | null>(null);
  useEffect(() => {
    if (!kompaniyaId || aktId == null || !(obyektId > 0)) { setD(null); return; }
    let tirik = true;
    setD(null);
    void f2OgohOl(kompaniyaId, obyektId, aktId).then((r) => { if (tirik) setD({ aktId, natija: r.ok ? r.natija : null, xato: r.ok || r.code === 'FUNKSIYA_YOQ' ? null : r.error }); });
    return () => { tirik = false; };
  }, [kompaniyaId, obyektId, aktId, versiya]);
  return d && d.aktId === aktId ? d : null;
}

/** Tasdiq oynasi uchun: ogohlantirishni uzoq kutmaydi. Kechiksa null (tasdiq to'xtamaydi, ogohlantirish F-2 sahifasining o'zida chiqadi). */
export async function f2OgohTez(kompaniyaId: number, obyektId: number, aktId: number, kutish = 2500) {
  let vaqt: ReturnType<typeof setTimeout> | undefined;
  const kech = new Promise<null>((ha) => { vaqt = setTimeout(() => ha(null), kutish); });
  try { return await Promise.race([f2OgohOl(kompaniyaId, obyektId, aktId), kech]); } catch { return null; } finally { clearTimeout(vaqt); }
}

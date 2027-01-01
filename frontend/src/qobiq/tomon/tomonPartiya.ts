/**
 * Faol kompaniya pudratchi EMASMI (loyihachi, texnik nazorat, laboratoriya, yetkazib beruvchi, buyurtmachi)?
 * Mavqe + faoliyat bo'yicha; hamma yo'nalishi shu guruhda bo'lsagina. Noma'lum yoki server javob bermasa — null (avvalgi ko'rinish).
 */
import { useEffect, useState } from 'react';
import { faoliyatOl } from '../../api/t2-katalog';
import { kompaniyaProfilOl } from '../../api/kompaniya-profil-yuklovchi';
import { mavqeYonalishi, profillar } from './asbobProfil';

export type Partiya = 'loyihachi' | 'texnadzor' | 'laboratoriya' | 'yetkazuvchi' | 'buyurtmachi';
const PARTIYALAR: readonly string[] = ['loyihachi', 'texnadzor', 'laboratoriya', 'yetkazuvchi', 'buyurtmachi'];

/** Bank/investor/sug'urta («moliyachi» profili) ham pudratchi emas: smeta → F-2 yo'li va modul tanlovi unga ko'rsatilmaydi. O'z «birinchi qadamlar»i
 *  bo'lguncha buyurtmachinikini oladi — uning kabineti moliyachiga faqat ko'riladigan ko'rinishni chizadi (ZakazchikKabinet). */
export function partiyaKodi(yonalishlar: string[]): Partiya | null {
  const kodlar = profillar(yonalishlar).map((x) => (x.kod === 'moliyachi' ? 'buyurtmachi' : x.kod));
  return kodlar.length > 0 && kodlar.every((k) => PARTIYALAR.includes(k)) ? (kodlar[0] as Partiya) : null;
}

const KESH = new Map<number, Partiya | null>();

export async function partiyaOl(kid: number): Promise<Partiya | null> {
  const bor = KESH.get(kid);
  if (bor !== undefined) return bor;
  let mavqe: string | null = null;
  let faoliyat: string[] | null = null;
  try { const p = await kompaniyaProfilOl(kid); mavqe = mavqeYonalishi(typeof p?.mavqe === 'string' ? p.mavqe : null); } catch { /* noma'lum */ }
  try { const r = await faoliyatOl(kid); if (r?.ok && Array.isArray(r.natija?.faoliyat)) faoliyat = r.natija.faoliyat.map((x) => x.yonalish); } catch { /* noma'lum */ }
  if (mavqe == null && faoliyat == null) return null;
  const kod = partiyaKodi([...(mavqe ? [mavqe] : []), ...(faoliyat ?? [])]);
  KESH.set(kid, kod);
  return kod;
}

export function usePartiya(kid: number | null, sora = true): Partiya | null {
  const [v, setV] = useState<{ kid: number; kod: Partiya | null } | null>(null);
  useEffect(() => {
    let tirik = true;
    if (!sora || kid == null) return;
    void partiyaOl(kid).then((kod) => { if (tirik) setV({ kid, kod }); });
    return () => { tirik = false; };
  }, [kid, sora]);
  if (kid == null) return null;
  return KESH.get(kid) ?? (v?.kid === kid ? v.kod : null);
}

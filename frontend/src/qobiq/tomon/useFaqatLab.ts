/** Faol kompaniya faqat laboratoriyami (Mavqe + faoliyat)? Noma'lum yoki server javob bermasa — yo'q. Router talab qilmaydi. */
import { useEffect, useState } from 'react';
import { faoliyatOl } from '../../api/t2-katalog';
import { kompaniyaProfilOl } from '../../api/kompaniya-profil-yuklovchi';
import { mavqeYonalishi, profillar } from './asbobProfil';

const KESH = new Map<number, boolean>();
const kalit = (kid: number) => `qurai-faqat-lab:${kid}`;
const eslangan = (kid: number): boolean | null => { try { const v = localStorage.getItem(kalit(kid)); return v === '1' ? true : v === '0' ? false : null; } catch { return null; } };
const esla = (kid: number, lab: boolean) => { KESH.set(kid, lab); try { localStorage.setItem(kalit(kid), lab ? '1' : '0'); } catch { /* ixtiyoriy */ } };

async function aniqla(kid: number): Promise<boolean | null> {
  let mavqe: string | null = null;
  let faoliyat: string[] | null = null;
  try { const p = await kompaniyaProfilOl(kid); mavqe = mavqeYonalishi(typeof p?.mavqe === 'string' ? p.mavqe : null); } catch { /* noma'lum */ }
  try { const r = await faoliyatOl(kid); if (r?.ok && Array.isArray(r.natija?.faoliyat)) faoliyat = r.natija.faoliyat.map((x) => x.yonalish); } catch { /* noma'lum */ }
  if (mavqe == null && faoliyat == null) return null;
  const pr = profillar([...(mavqe ? [mavqe] : []), ...(faoliyat ?? [])]);
  return pr.length > 0 && pr.every((x) => x.kod === 'laboratoriya');
}

/** null — hali aniqlanmagan. `sora=false` — so'rov yubormaydi, faqat oxirgi ma'lum javob. */
export function useFaqatLab(kid: number | null, sora = true): boolean | null {
  const [v, setV] = useState<{ kid: number; lab: boolean } | null>(null);
  useEffect(() => {
    let tirik = true;
    if (!sora || kid == null || KESH.has(kid)) return;
    void aniqla(kid).then((lab) => { if (lab != null) esla(kid, lab); if (tirik) setV({ kid, lab: lab === true }); });
    return () => { tirik = false; };
  }, [kid, sora]);
  if (kid == null) return false;
  return KESH.get(kid) ?? (v?.kid === kid ? v.lab : eslangan(kid));
}

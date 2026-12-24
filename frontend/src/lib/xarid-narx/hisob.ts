/**
 * Ta'minotchi uchun narx tarixi: oylik mediana, «birinchi oydan oxirgi oygacha necha foiz» va hozir kim arzon beryapti.
 * Faqat statistika (mediana, foiz) — summa hisoblanmaydi. Narxi yozilmagan kirim hisobga kirmaydi (0 emas). Smeta va F-2 narxi bu yerga kelmaydi.
 */
import { guruhla, materialKaliti, taminotchiKaliti } from '../taminot-nazorat/hisob';
import { foizFarq, mediana, oyi, oylar } from '../taminot-nazorat/statistika';

export type NarxKirim = { id: number; sana: string; nomi: string; birligi: string; miqdor: number | null; narx: number | null; taminotchi: string | null; nds: 'siz' | 'nomalum' };
export type NarxMaterial = { kalit: string; nomi: string; birligi: string; kirimlar: NarxKirim[]; narxli: number };
export type NarxXulosa = {
  oylar: string[]; qiymatlar: (number | null)[];
  /** Birinchi va oxirgi narxli oy orasidagi farq; bitta oy bo'lsa null. */
  foiz: number | null; oxirgiNarx: number | null;
  /** Oxirgi 90 kunda (material oxirgi kirimidan orqaga) kamida ikki ta'minotchi bo'lsa — medianasi eng past. */
  arzon: { nom: string; narx: number } | null; taminotchiSoni: number;
  ndsNomalum: number;
};

const sonmi = (x: number | null): x is number => x != null && Number.isFinite(x) && x > 0;

export function narxMateriallari(kirimlar: readonly NarxKirim[]): NarxMaterial[] {
  return [...guruhla(kirimlar, (k) => materialKaliti(k.nomi, k.birligi))]
    .map(([kalit, q]) => { const s = [...q].sort((a, b) => a.sana.localeCompare(b.sana) || a.id - b.id); const oxir = s[s.length - 1]; return { kalit, nomi: oxir.nomi, birligi: oxir.birligi, kirimlar: s, narxli: s.filter((x) => sonmi(x.narx)).length }; })
    .filter((m) => m.narxli > 0)
    .sort((a, b) => b.narxli - a.narxli || a.nomi.localeCompare(b.nomi));
}

/** Boshqa ekrandan kelgan material (talabnoma nomi) uchun mos guruh. */
export const materialTop = (m: readonly NarxMaterial[], nomi: string, birligi: string | null): NarxMaterial | null => {
  const k = materialKaliti(nomi, birligi);
  return (k ? m.find((x) => x.kalit === k) : null) ?? null;
};

const kunOldin = (sana: string, kun: number) => new Date(Date.parse(sana + 'T00:00:00Z') - kun * 86_400_000).toISOString().slice(0, 10);

export function narxXulosa(m: NarxMaterial): NarxXulosa {
  const q = m.kirimlar.filter((k): k is NarxKirim & { narx: number } => sonmi(k.narx));
  const oylik = guruhla(q, (k) => oyi(k.sana));
  const kalitlar = [...oylik.keys()].sort();
  const hamma = kalitlar.length ? oylar(kalitlar[0], kalitlar[kalitlar.length - 1]) : [];
  const med = (o: string) => { const x = oylik.get(o); return x ? mediana(x.map((k) => k.narx)) : null; };
  const birinchi = kalitlar.length ? med(kalitlar[0]) : null, oxirgi = kalitlar.length ? med(kalitlar[kalitlar.length - 1]) : null;
  const chegara = q.length ? kunOldin(q[q.length - 1].sana, 90) : '';
  const tam = [...guruhla(q.filter((k) => k.sana >= chegara), (k) => taminotchiKaliti(k.taminotchi))]
    .map(([, x]) => ({ nom: x[x.length - 1].taminotchi as string, narx: mediana(x.map((k) => k.narx)) as number })).sort((a, b) => a.narx - b.narx);
  return {
    oylar: hamma, qiymatlar: hamma.map(med), foiz: kalitlar.length > 1 ? foizFarq(oxirgi, birinchi) : null, oxirgiNarx: oxirgi,
    // Ikki ta'minotchi teng narx bersa — «eng arzon» degan gap yo'q.
    arzon: tam.length > 1 && tam[0].narx < tam[1].narx ? tam[0] : null, taminotchiSoni: tam.length, ndsNomalum: q.filter((k) => k.nds === 'nomalum').length,
  };
}

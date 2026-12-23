/**
 * «Nega narx yo'q?» — narxsiz kirimlar sabab bo'yicha sanaladi (har kirim bitta sababda). Sof funksiya.
 * Asos: tizimdagi narx kuzatuvlari (faktura va kirim narxlari) va tasdiqlangan nom juftlari. Manba fayllari qayta o'qilmaydi.
 */
import { KUN_CHEGARA } from './bir-c';
import { materialKaliti, type Kirim } from './hisob';
import type { Kuzatuv } from './kuzatuv';

export type NarxsizSabab = { nomsiz: number; nomTopilmadi: number; sanaUzoq: number; yozilmagan: number };

const kun = (s: string) => Date.parse(`${s}T00:00:00Z`) / 86_400_000;

/** `juftlar` — kirimdagi material kaliti -> 1C dagi material kaliti. */
export function narxsizSabablari(kirimlar: readonly Kirim[], kuz: readonly Kuzatuv[], juftlar: ReadonlyMap<string, string> = new Map()): NarxsizSabab {
  const sanalar = new Map<string, number[]>();
  for (const x of kuz) if (x.kalit) { const a = sanalar.get(x.kalit); if (a) a.push(kun(x.sana)); else sanalar.set(x.kalit, [kun(x.sana)]); }
  const out: NarxsizSabab = { nomsiz: 0, nomTopilmadi: 0, sanaUzoq: 0, yozilmagan: 0 };
  for (const k of kirimlar) {
    if (k.narx != null) continue;
    const kalit = materialKaliti(k.nomi, k.birligi);
    if (!kalit) { out.nomsiz += 1; continue; }
    const xs = [...(sanalar.get(kalit) ?? []), ...(sanalar.get(juftlar.get(kalit) ?? '') ?? [])];
    if (!xs.length) out.nomTopilmadi += 1;
    else if (xs.some((d) => Math.abs(d - kun(k.sana)) <= KUN_CHEGARA)) out.yozilmagan += 1;
    else out.sanaUzoq += 1;
  }
  return out;
}

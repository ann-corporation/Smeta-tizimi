/**
 * M-29 «ishlar bo'yicha»: smeta ishi → materiallari, norma ↔ fakt. TOZA modul, yangi formula yo'q.
 *
 * Fakt — faqat `t2_m29_chiqim_qator` bog'lanishlaridan (chiqim → smeta resurs qatori, server miqdori). Chiqim ishlarga taqsimlanmagan
 * (`taqsimlanmagan`) yoki umuman bog'lanmagan bo'lsa — shu material ishlaridagi fakt NOMA'LUM; norma ulushi bo'yicha bo'lish YO'Q.
 * Taqsimlangan qismi `kamida` da turadi (haqiqiysi shundan kam emas).
 */
import { kopN, qosh } from '../hisob-yadro/yaxlit';
import type { M29IziChiqim } from '../../api/t2-m29';
import type { M29Natija } from './index';
import { m29Moslagich, type M29Sinonim } from './moslash';

export type M29IshSabab = /** Bitta chiqim bir nechta ishga, taqsimi yozilmagan. */ 'taqsimlanmagan' | /** Shu materialda ishga bog'lanmagan chiqim bor. */ 'boglanmagan' | /** Shu ishga chiqim yozilmagan. */ 'chiqim_yoq';
export type M29IshFakt = { fakt: number | null; farq: number | null; kamida: number | null; sabab: M29IshSabab | null };
export type M29IshMaterial = { kalit: string; nom: string; birlik: string | null; normaOy: number | null; normaJami: number | null; normaNomalum: boolean; oy: M29IshFakt; jami: M29IshFakt };
export type M29IshGuruh = { blId: number; kod: string | null; nom: string; birlik: string | null; hajmOy: number | null; hajmJami: number | null; materiallar: M29IshMaterial[] };

const EPS = 1e-9;
const r6 = (x: number) => kopN(x, 1, 6);
/** Bittasi noma'lum bo'lsa yig'indi ham noma'lum. */
const qoshN = (a: number | null, b: number | null) => (a == null || b == null ? null : qosh(a, b));
type Yig = { ish: Map<string, number>; taqsimsiz: Set<string>; boglanmagan: Set<string> };

export function m29IshKesimi(n: M29Natija, izi: readonly M29IziChiqim[], sinonimlar: readonly M29Sinonim[] = []): M29IshGuruh[] {
  const mats = n.guruhlar.flatMap((g) => g.materiallar);
  const mosla = m29Moslagich(mats, sinonimlar);
  const qatorda = new Map<number, { kalit: string; blId: number }>();
  for (const m of mats) for (const i of m.ishlar) qatorda.set(i.qatorId, { kalit: m.kalit, blId: i.blId });

  const ishlar = new Map<number, M29IshGuruh>();
  const guruh = (blId: number, q: Omit<M29IshGuruh, 'blId' | 'materiallar'>) => { const g = ishlar.get(blId) ?? { blId, ...q, materiallar: [] }; ishlar.set(blId, g); return g; };
  const yangi = (): Yig => ({ ish: new Map(), taqsimsiz: new Set(), boglanmagan: new Set() });
  const oy = yangi(), jami = yangi();
  /** Tasdiqlangan F-2 da yo'q ishga yozilgan chiqim — norma 0 qatori sifatida ko'rinadi (yo'qolmaydi). */
  const f2siz = new Map<string, { blId: number; kod: string | null; nom: string; kalit: string }>();

  for (const c of izi) {
    const davr = c.sana.slice(0, 7);
    if (davr > n.davr) continue;
    const boshi = mosla(c.nomi, c.birligi).mos;
    const kalit = boshi?.kalit ?? c.qatorlar.map((q) => qatorda.get(q.qator_id)?.kalit).find(Boolean);
    if (!kalit) continue; // smetada yo'q material — «Smetada yo'q» oynasida
    for (const y of davr === n.davr ? [oy, jami] : [jami]) {
      if (!c.qatorlar.length) { y.boglanmagan.add(kalit); continue; }
      for (const q of c.qatorlar) {
        const blId = qatorda.get(q.qator_id)?.blId ?? q.ish_qator_id;
        // Birlik nisbati noma'lum yoki ishi yo'q — taqsim noma'lum.
        if (blId == null || !boshi) { y.boglanmagan.add(kalit); continue; }
        const k = `${blId}|${kalit}`;
        if (!qatorda.has(q.qator_id)) f2siz.set(k, { blId, kod: q.ish_kod, nom: q.ish_nom ?? '(ish aniqlanmagan)', kalit });
        if (q.miqdor == null) y.taqsimsiz.add(k);
        else y.ish.set(k, qosh(y.ish.get(k) ?? 0, boshi.koef === 1 ? q.miqdor : kopN(q.miqdor, boshi.koef, 9)));
      }
    }
  }

  const faktOl = (y: Yig, blId: number, kalit: string, norma: number | null): M29IshFakt => {
    const k = `${blId}|${kalit}`, malum = y.ish.get(k) ?? null, kamida = malum == null ? null : r6(malum);
    if (y.taqsimsiz.has(k)) return { fakt: null, farq: null, kamida, sabab: 'taqsimlanmagan' };
    if (y.boglanmagan.has(kalit)) return { fakt: null, farq: null, kamida, sabab: 'boglanmagan' };
    if (kamida == null) return { fakt: null, farq: null, kamida: null, sabab: norma == null || norma > EPS ? 'chiqim_yoq' : null };
    return { fakt: kamida, farq: norma == null ? null : r6(qosh(kamida, -norma)), kamida, sabab: null };
  };

  for (const m of mats) {
    // Bitta ishda bir material bir necha resurs qatorida bo'lishi mumkin — norma yig'iladi, fakt ish + material bo'yicha.
    const ishda = new Map<number, { normaOy: number | null; normaJami: number | null; nomalum: boolean }>();
    for (const i of m.ishlar) {
      guruh(i.blId, { kod: i.kod, nom: i.nom, birlik: i.birlik, hajmOy: i.hajmOy, hajmJami: i.hajmJami });
      const x = ishda.get(i.blId) ?? { normaOy: 0, normaJami: 0, nomalum: false };
      ishda.set(i.blId, { normaOy: qoshN(x.normaOy, i.normaOy), normaJami: qoshN(x.normaJami, i.normaJami), nomalum: x.nomalum || !!i.normaNomalum });
    }
    for (const x of f2siz.values()) {
      if (x.kalit !== m.kalit || ishda.has(x.blId)) continue;
      guruh(x.blId, { kod: x.kod, nom: x.nom, birlik: null, hajmOy: null, hajmJami: null });
      ishda.set(x.blId, { normaOy: 0, normaJami: 0, nomalum: false });
    }
    for (const [blId, x] of ishda) {
      const normaOy = x.normaOy == null ? null : r6(x.normaOy), normaJami = x.normaJami == null ? null : r6(x.normaJami);
      ishlar.get(blId)!.materiallar.push({ kalit: m.kalit, nom: m.nom, birlik: m.birlik, normaOy, normaJami, normaNomalum: x.nomalum,
        oy: faktOl(oy, blId, m.kalit, normaOy), jami: faktOl(jami, blId, m.kalit, normaJami) });
    }
  }
  return [...ishlar.values()].filter((g) => g.materiallar.length);
}

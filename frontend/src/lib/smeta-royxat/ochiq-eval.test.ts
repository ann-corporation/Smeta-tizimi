import { describe, expect, it } from 'vitest';
import { royxatKatalogi } from '../smeta-ai/norm-juft-eval';
import { kodKalit } from '../smeta-ai/resurs-kalit';
import { avtoTanlov, type AiKatalog } from '../smeta-ai/worker';
import toplam from './fixtures/ochiq-normalar.json';
import { birgaTasdiqlanadimi, qatorHolati, royxatMosla } from './moslash';

/**
 * Ochiq aniqlik o'lchovi: `npx vitest run src/lib/smeta-royxat/ochiq-eval.test.ts`.
 * To'plam o'ylab topilgan va kichik (320 norma): bu yerdagi foizlar to'liq katalog (48 083 ish) uchun va'da EMAS, faqat orqaga ketishni ushlaydi.
 * To'liq katalogda o'lchash: `norm-juft-eval.local.test.ts`.
 */
type Savol = { til: string; ibora: string; birlik: string; kod: string | null; tolqin: string };
const savollar = toplam.savollar as Savol[];
const TIL = { smeta: 'smeta', ru: 'ru', uz: 'uz', kir: 'kir' };
type Olchov = { n: number; top1: number; top3: number; tayyor: number; xato: number; birga: number; birgaXato: number };

async function olcha(k: AiKatalog, s: readonly Savol[]): Promise<Olchov> {
  const o: Olchov = { n: s.length, top1: 0, top3: 0, tayyor: 0, xato: 0, birga: 0, birgaXato: 0 };
  const qatorlar = await royxatMosla(s.map((x, i) => ({ id: `i${i}`, raqam: null, bolim: `b${i}`, nom: x.ibora, birlik: x.birlik, hajm: '1', kod: null, izoh: null, manba: { fayl: 'ochiq', tur: 'matn' as const, qator: i * 50 + 1 }, ogoh: [] })),
    k, { mosla: async (ishlar, qoshni, xotira) => ishlar.map(i => avtoTanlov(k, i, qoshni, 20, xotira)) }, null);
  qatorlar.forEach((q, i) => {
    const kerak = s[i].kod && kodKalit(s[i].kod!), top = q.niyat.nomzodlar.slice(0, 3).map(n => kodKalit(n.kod));
    if (kerak && top[0] === kerak) o.top1++;
    if (kerak && top.includes(kerak)) o.top3++;
    if (!q.niyat.tanlangan) return;
    const togri = kodKalit(q.niyat.tanlangan.kod) === kerak, h = qatorHolati(q);
    if (h === 'TAYYOR') { o.tayyor++; if (!togri) o.xato++; }
    if (h === 'TASDIQ' && birgaTasdiqlanadimi(q)) { o.birga++; if (!togri) o.birgaXato++; }
  });
  return o;
}

describe('ochiq to‘plamda aniqlik', () => {
  const tola = royxatKatalogi(toplam.normalar);
  const bor = savollar.filter(s => s.kod && s.tolqin === 'B'), yoq = savollar.filter(s => !s.kod);

  it('ko‘rilmagan B to‘lqini: tillar bo‘yicha', async () => {
    const r: Record<string, Olchov> = {};
    for (const til of Object.values(TIL)) r[til] = await olcha(tola, bor.filter(s => s.til === til));
    const jami = await olcha(tola, bor);
    console.table({ ...r, jami });
    // O'lchangan: 137, 185, 0 xato. Chegaralar ozgina pastroq; pastga tushirishdan oldin sababi topilsin.
    expect(jami.top1).toBeGreaterThanOrEqual(133);
    expect(jami.top3).toBeGreaterThanOrEqual(180);
    expect(jami.xato).toBeLessThanOrEqual(1);
    expect(jami.birgaXato).toBeLessThanOrEqual(1);
  }, 120_000);

  it('to‘g‘ri norma katalogda yo‘q bo‘lsa: «Tayyor» deyarli chiqmaydi', async () => {
    const savol = await olcha(tola, yoq);
    // Har savolning to'g'ri normasi katalogdan olib tashlanadi (guruhlab: tezlik uchun 8 katalog).
    const j: Olchov = { n: 0, top1: 0, top3: 0, tayyor: 0, xato: 0, birga: 0, birgaXato: 0 };
    for (let g = 0; g < 8; g++) {
      const s = bor.filter((_, i) => i % 8 === g), olingan = new Set(s.map(x => kodKalit(x.kod!)));
      const o = await olcha(royxatKatalogi(toplam.normalar.filter(n => !olingan.has(kodKalit(n.kod)))), s);
      for (const x of Object.keys(j) as (keyof Olchov)[]) j[x] += o[x];
    }
    console.table({ 'kod=null savollar': savol, 'normasi olib tashlangan': j });
    // O'lchangan: 0 va 1.
    expect(savol.tayyor + savol.birga).toBeLessThanOrEqual(1);
    expect(j.tayyor).toBeLessThanOrEqual(2);
    expect(j.birga).toBeLessThanOrEqual(2);
  }, 120_000);
});

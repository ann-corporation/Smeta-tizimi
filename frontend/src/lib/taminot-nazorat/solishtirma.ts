/**
 * BITTA MATERIAL — TO'RT NARX (smeta, katalog, faktura, kirim) va YOPILAYOTGAN/YOPILGAN F-2 dagi arzon va qimmat narx.
 * Sof funksiyalar; faqat ko'rsatish: F-2 summasi, narxi yoki hajmi bu yerdan HECH QACHON o'zgarmaydi. Hamma narx QQS siz, ustamasiz.
 * Asosiy manba — kirim; kirim narxi yo'q bo'lsa faktura. Noma'lum = null.
 */
import { ayir, jami, kop2 } from '../hisob-yadro';
import { guruhla, materialKaliti, type Kirim } from './hisob';
import type { Kuzatuv } from './kuzatuv';
import type { KatalogNarx } from './narx-harakati';
import { birYilOldin, foizFarq, mediana } from './statistika';

export const SOLISH = { /** Shundan kichik farq aytilmaydi. */ foiz: 5, /** Kirim va faktura shuncha kun ichida bo'lsa solishtiriladi. */ kun: 92 } as const;
export type TortNarx = {
  smeta: number | null; katalog: { narx: number; chorak: string; soni: number } | null;
  faktura: { narx: number; sana: string; taminotchi: string | null } | null; kirim: { narx: number; sana: string; taminotchi: string | null } | null;
};
export type TortXulosa = { kod: 'NARX_YOQ' | 'FAKTURA_YUQORI' | 'KIRIM_YUQORI' | 'SMETA_PAST' | 'SMETA_YUQORI' | 'KATALOG_PAST' | 'KATALOG_YUQORI' | 'MOS'; foiz?: number };

const oxirgi = <T extends { sana: string }>(xs: readonly T[]): T | null => xs.reduce<T | null>((a, b) => (!a || b.sana >= a.sana ? b : a), null);

export function tortNarx(kalit: string, p: { smeta: number | null; kirimlar: readonly Kirim[]; kuzatuvlar: readonly Kuzatuv[]; katalog: readonly KatalogNarx[] }): TortNarx {
  const k = oxirgi(p.kirimlar.filter((x) => x.narx != null));
  // Kirim narxining QQS holati bilan bir xil fakturagina solishtiriladi (aralashtirilmaydi).
  const nds = k?.nds ?? 'siz', fs = oxirgi(p.kuzatuvlar.filter((x) => x.manba === 'faktura' && x.kalit === kalit && (!k || x.nds === nds)));
  const kat = p.katalog.filter((x) => materialKaliti(x.nomi, x.birligi) === kalit);
  const ch = kat.map((x) => x.chorak).sort().pop() ?? null, kk = kat.filter((x) => x.chorak === ch);
  return {
    smeta: p.smeta, katalog: ch ? { narx: mediana(kk.map((x) => x.narx))!, chorak: ch, soni: kk.length } : null,
    faktura: fs ? { narx: fs.narx, sana: fs.sana, taminotchi: fs.taminotchi } : null,
    kirim: k ? { narx: k.narx!, sana: k.sana, taminotchi: k.taminotchi } : null,
  };
}

export function tortXulosa(n: TortNarx): TortXulosa[] {
  const real = n.kirim?.narx ?? n.faktura?.narx ?? null;
  if (real == null) return [{ kod: 'NARX_YOQ' }];
  const out: TortXulosa[] = [];
  const qosh = (d: number | null, yuqori: TortXulosa['kod'], past: TortXulosa['kod']) => { if (d != null && Math.abs(d) >= SOLISH.foiz) out.push({ kod: d > 0 ? yuqori : past, foiz: Math.abs(d) }); };
  if (n.kirim && n.faktura && Math.abs(Date.parse(n.faktura.sana) - Date.parse(n.kirim.sana)) <= SOLISH.kun * 86_400_000) qosh(foizFarq(n.kirim.narx, n.faktura.narx), 'KIRIM_YUQORI', 'FAKTURA_YUQORI');
  qosh(foizFarq(n.smeta, real), 'SMETA_YUQORI', 'SMETA_PAST');
  qosh(foizFarq(n.katalog?.narx, real), 'KATALOG_YUQORI', 'KATALOG_PAST');
  return out.length ? out : [{ kod: 'MOS' }];
}

/* ───── F-2: arzon / qimmat yopish ───── */
/** `gacha` — F-2 oyining oxiri (YYYY-MM-31): shundan keyingi kirim o'sha paytda ma'lum emas edi. `ref` — bosilganda ochiladigan qator. */
export type YopishQator = { ref: number; nomi: string; birligi: string | null; hajm: number; narx: number | null; gacha: string; obyektId?: number | null; akt?: string | null };
export type RealNarx = Pick<Kuzatuv, 'narx' | 'sana' | 'taminotchi' | 'manba' | 'nds' | 'ishonch' | 'hujjat'>;
export type YopishSatr = { kalit: string; ref: number; nomi: string; birligi: string; hajm: number; narx: number; real: RealNarx; /** smeta narxi realdan necha foiz farq qiladi (- past) */ foiz: number; /** (real - narx) x hajm: + zarar, - foyda */ zarar: number; obyektId: number | null; akt: string | null };
export type YopishTahlil = { arzon: YopishSatr[]; qimmat: YopishSatr[]; zarar: number | null; foyda: number | null; tekshirildi: number; nomalum: number };

/** Shu sanagacha (12 oy ichida) eng oxirgi haqiqiy narx: avval kirim, bo'lmasa faktura. */
export function realNarxTopuvchi(kuz: readonly Kuzatuv[]): (kalit: string, gacha: string) => RealNarx | null {
  const m = guruhla(kuz, (x) => (x.kalit ? `${x.manba}|${x.kalit}` : null));
  return (kalit, gacha) => {
    for (const manba of ['kirim', 'faktura'] as const) {
      const a = oxirgi((m.get(`${manba}|${kalit}`) ?? []).filter((x) => x.sana <= gacha && x.sana > birYilOldin(gacha)));
      if (a) return { narx: a.narx, sana: a.sana, taminotchi: a.taminotchi, manba, nds: a.nds, ishonch: a.ishonch, hujjat: a.hujjat };
    }
    return null;
  };
}

/** Bir obyekt + akt + material + narx bitta satr: storno (minus hajm) o'z plyusini yopadi. */
/** `kalitOl` — smetadagi nom boshqacha yozilgan bo'lsa, tasdiqlangan lug'at orqali material kaliti. */
export function yopishTahlili(qatorlar: readonly YopishQator[], real: (kalit: string, gacha: string) => RealNarx | null, kalitOl: (nomi: string, birlik: string | null) => string | null = () => null): YopishTahlil {
  const m = new Map<string, YopishSatr[]>(); let tekshirildi = 0, nomalum = 0;
  for (const q of qatorlar) {
    const kalit = kalitOl(q.nomi, q.birligi) ?? materialKaliti(q.nomi, q.birligi);
    const r = kalit && q.narx != null && q.narx > 0 && q.hajm !== 0 ? real(kalit, q.gacha) : null;
    if (!r) { nomalum += 1; continue; }
    tekshirildi += 1;
    const guruh = `${q.obyektId ?? ''}|${q.akt ?? ''}|${kalit}|${q.narx}|${r.narx}`;
    const s: YopishSatr = { kalit: guruh, ref: q.ref, nomi: q.nomi, birligi: q.birligi!, hajm: q.hajm, narx: q.narx!, real: r, foiz: foizFarq(q.narx, r.narx)!, zarar: kop2(ayir(r.narx, q.narx!), q.hajm), obyektId: q.obyektId ?? null, akt: q.akt ?? null };
    const a = m.get(guruh); if (a) a.push(s); else m.set(guruh, [s]);
  }
  const satr = [...m.values()].map((a): YopishSatr => (a.length === 1 ? a[0] : { ...a[0], hajm: Math.round(a.reduce((s, x) => s + x.hajm, 0) * 1e6) / 1e6, zarar: jami(a.map((x) => x.zarar)) })).filter((x) => Math.abs(x.foiz) >= SOLISH.foiz);
  const arzon = satr.filter((x) => x.zarar > 0).sort((a, b) => b.zarar - a.zarar), qimmat = satr.filter((x) => x.zarar < 0).sort((a, b) => a.zarar - b.zarar);
  return { arzon, qimmat, tekshirildi, nomalum, zarar: tekshirildi ? jami(arzon.map((x) => x.zarar)) : null, foyda: tekshirildi ? -jami(qimmat.map((x) => x.zarar)) || 0 : null };
}

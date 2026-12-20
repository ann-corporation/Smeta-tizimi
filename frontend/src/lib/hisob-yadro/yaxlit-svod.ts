/**
 * YAXLIT SVOD bo'limlari (egasi qoidasi): yaxlit svod summasi — bu boshqa shartnoma yoki ish (smeta, shartnoma yoki
 * boshqa manbadan — yechim universal). Uning BUTUN tarkibi aynan shu summaga yig'iladi; QQS dan boshqa ustama YO'Q.
 * Egasi (2026-10-30): svodda yaxlit qator НДС dan KEYIN — summa QQS BILAN va yakuniy; ВСЕГО = ishlar ВСЕГО + svod aynan.
 * Server (20261116000000): `t2_nakrutka_yaxlit_qosh_v2` / `_t2_summa_paket_hisob_v1` — shu qoida bilan aynan (tiyingacha).
 *
 * «Ustamasiz» ko'rsatkich tarkibdan kelib chiqadi: bolalar summasi svod summasiga MASSHTABLANADI va tiyingacha
 * TAQSIMLANADI (eng katta qoldiq usuli), shunda Σ bolalar = svod summasi (QQS siz) aynan.
 */
import { aniqOl, aniqTiyin, ayir, jami as jamiQosh, kopBol2, qosh, tiyinSon, yaxlit2, type Aniq } from './yaxlit';
import { qqsAjrat2, qqsOshir2 } from './nds';

/** Bo'lim QQS siz yaxlit summasi: svod summasi (QQS bilan) va stavka bo'lsa — undan; aks holda bolalar summasi. */
export function yaxlitQqssiz(svodSumma: number | null | undefined, qqsStavka: number | null | undefined, bolalarSumma: number | null | undefined): number | null {
  if (svodSumma != null && Number.isFinite(svodSumma)) {
    if (qqsStavka == null || !Number.isFinite(qqsStavka)) return null; // stavka noma'lum — taxmin yo'q
    return qqsAjrat2(svodSumma, qqsStavka);
  }
  return bolalarSumma == null ? null : yaxlit2(bolalarSumma);
}

/**
 * Bolalarni yaxlit summaga taqsimlash: har bola ulushi = summa × (yaxlit / Σ bolalar), tiyingacha; yaxlitlash qoldig'i
 * eng katta kasr qoldiqli bolalarga beriladi — Σ natija = yaxlit aynan. Σ bolalar = 0 yoki noma'lum bola bor — null.
 */
export function yaxlitTaqsim<T extends { id: number | string; summa: number | null }>(yaxlit: number, bolalar: readonly T[]): Map<T['id'], number> | null {
  if (!bolalar.length || bolalar.some((b) => b.summa == null || !Number.isFinite(b.summa))) return null;
  const hadlar = bolalar.map((b) => aniqOl(b.summa as number) as Aniq);
  const s = Math.max(...hadlar.map((h) => h.s));
  const ms = hadlar.map((h) => h.m * 10n ** BigInt(s - h.s)); // umumiy masshtabdagi butun sonlar
  const jami = ms.reduce((t, x) => t + x, 0n);
  if (jami === 0n) return null;
  const maqsad = aniqTiyin(aniqOl(yaxlit2(yaxlit)) as Aniq); // tiyin
  const past: bigint[] = [], qol: bigint[] = [];
  // ulush = summa x maqsad / jami (aniq); pastga (−∞ tomon) butun, qoldiq alohida
  const den = jami < 0n ? -jami : jami;
  for (const m of ms) {
    const num = jami < 0n ? -m * maqsad : m * maqsad;
    let q = num / den, r = num % den;
    if (r < 0n) { q -= 1n; r += den; }
    past.push(q); qol.push(r);
  }
  let qoldiq = maqsad - past.reduce((t, x) => t + x, 0n);
  const tartib = ms.map((_, i) => i).sort((a, b) => (qol[b] > qol[a] ? 1 : qol[b] < qol[a] ? -1 : a - b));
  for (let j = 0; qoldiq > 0n && tartib.length; j = (j + 1) % tartib.length, qoldiq--) past[tartib[j]]++;
  const out = new Map<T['id'], number>();
  bolalar.forEach((b, i) => out.set(b.id, tiyinSon(past[i])));
  return out;
}
/** Bola qatorining yaxlit ulushi (masshtab koeffitsienti: yaxlit / Σ bolalar). Σ = 0 — null. */
export function yaxlitMasshtab(yaxlit: number | null | undefined, bolalarSumma: number | null | undefined): number | null {
  if (yaxlit == null || bolalarSumma == null || Math.abs(bolalarSumma) < 1e-9) return null;
  return yaxlit / bolalarSumma;
}

/**
 * Ko'rinishdagi (fakt, oy, qoldiq…) yaxlit summa = yaxlit × (ko'rinishdagi bolalar / smetadagi bolalar) — bajarilish
 * ulushi bo'yicha. F2 ko'rinishida masshtablanmaydi (tasdiqlangan summa aynan olinadi — `korinish.ts`).
 */
export function yaxlitKorinish(yaxlit: number | null | undefined, smetaBolalar: number | null | undefined, korinishBolalar: number | null | undefined): number | null {
  if (yaxlit == null || smetaBolalar == null || korinishBolalar == null || smetaBolalar === 0 || !Number.isFinite(yaxlit + smetaBolalar + korinishBolalar)) return null;
  return kopBol2(yaxlit, korinishBolalar, smetaBolalar); // ROUND(yaxlit x korinish / smeta, 2), aniq
}

/**
 * Yaxlit svod summasi (egasi 2026-10-30): svodda yaxlit qator НДС dan KEYIN — `svodSumma` QQS BILAN va YAKUNIY.
 * QQS siz = ROUND(svod / (1 + stavka), 2) — faqat ko'rsatish/tahlil; QQS = svod − QQS siz (AYIRMA, yig'indi aynan qaytadi).
 * Svod summasi yo'q (sof tarkib) — bolalar summasi QQS siz, QQS bilan = ×(1 + QQS) (stavka noma'lum — null).
 */
export function yaxlitSvodSumma(svodSumma: number | null | undefined, qqsStavka: number | null | undefined, bolalarSumma: number | null | undefined, ndsFoiz: number | null | undefined): { qqsBilan: number | null; qqssiz: number | null; qqs: number | null } {
  if (svodSumma != null && Number.isFinite(svodSumma)) {
    const qqsBilan = yaxlit2(svodSumma);
    const st = qqsStavka ?? ndsFoiz;
    const qqssiz = st == null || !Number.isFinite(st) ? null : qqsAjrat2(svodSumma, st);
    return { qqsBilan, qqssiz, qqs: qqssiz == null ? null : yaxlit2(ayir(qqsBilan, qqssiz)) };
  }
  if (bolalarSumma == null) return { qqsBilan: null, qqssiz: null, qqs: null };
  const qqssiz = yaxlit2(bolalarSumma);
  const qqsBilan = yaxlitKOplate(qqssiz, ndsFoiz);
  return { qqsBilan, qqssiz, qqs: qqsBilan == null ? null : yaxlit2(ayir(qqsBilan, qqssiz)) };
}

/**
 * Ishlar natijasi (ИТОГО-4, НДС, ВСЕГО) + yaxlit svod (QQS bilan, aynan) → sarlavha: ВСЕГО = ishlar ВСЕГО + svod
 * (aynan, ÷/× aylanmasiz); ИТОГО-4 = ishlar + svod QQS siz; НДС = ishlar НДС + (svod − svod QQS siz). Yaxlit yo'q — null.
 */
export function yaxlitBilanYakun(ishlar: { itogo4: number; nds: number | null; vsego: number | null }, yaxlit: { qqsBilan: number; qqssiz: number | null } | null | undefined): { itogo4: number | null; nds: number | null; vsego: number | null } | null {
  if (!yaxlit || !Number.isFinite(yaxlit.qqsBilan)) return null;
  const vsego = ishlar.vsego == null ? null : yaxlit2(qosh(ishlar.vsego, yaxlit.qqsBilan));
  if (yaxlit.qqssiz == null) return { itogo4: null, nds: null, vsego };
  return { itogo4: yaxlit2(qosh(ishlar.itogo4, yaxlit.qqssiz)), nds: ishlar.nds == null ? null : yaxlit2(qosh(ishlar.nds, ayir(yaxlit.qqsBilan, yaxlit.qqssiz))), vsego };
}
/** Yaxlit qatorning «к оплате» (QQS bilan) summasi: ustama yo'q, faqat QQS — koeffitsient (1 + НДС/100), masalan 1,12. */
export function yaxlitKOplate(summa: number | null | undefined, ndsFoiz: number | null | undefined): number | null {
  if (summa == null || ndsFoiz == null || !Number.isFinite(summa)) return null;
  return qqsOshir2(summa, ndsFoiz);
}

/**
 * Bo'lim qatorlariga taqsim (egasi: «butun tarkib aynan yaxlit summaga yig'iladi»): `jami` MA'LUM qatorlarning o'z summalari
 * ulushida tiyingacha taqsimlanadi (Σ = jami aynan). Noma'lum qator taqsimga kirmaydi (null qoladi). Hammasi 0 va jami 0 —
 * har qator 0. Aks holda taqsimlab bo'lmasa — null.
 */
export function yaxlitQatorlarga<T extends { id: number | string; summa: number | null }>(jami: number, qatorlar: readonly T[]): Map<T['id'], number> | null {
  // Noma'lum (null) qatorlar taqsimga KIRMAYDI va natijada yo'q (null qoladi, 0 emas) — chaqiruvchi diqqatga yozadi.
  const malum = qatorlar.filter((q) => q.summa != null && Number.isFinite(q.summa));
  if (!malum.length) return null;
  const t = yaxlitTaqsim(jami, malum);
  if (t) return t;
  if (Math.abs(jami) < 0.005) return new Map(malum.map((q) => [q.id, 0]));
  return null;
}

/** Taqsimlangan qatorlarning «к оплате» (×(1+QQS)): Σ = ROUND(Σ × (1+QQS), 2) aynan. QQS noma'lum — null. */
export function yaxlitKOplateTaqsim<K>(taqsim: ReadonlyMap<K, number>, ndsFoiz: number | null | undefined): Map<K, number> | null {
  if (ndsFoiz == null) return null;
  const qs = [...taqsim].map(([id, summa]) => ({ id: id as unknown as number, summa }));
  const jami = yaxlitKOplate(jamiQosh(qs.map((q) => q.summa)), ndsFoiz);
  if (jami == null) return null;
  return yaxlitQatorlarga(jami, qs) as unknown as Map<K, number> | null;
}

/** Bo'limning ko'rinishdagi jami: smeta ko'rinishida — yaxlitning o'zi; boshqasida yaxlit × (ko'rinish / smeta). */
export function yaxlitBolimJami(yaxlit: number, smeta: number | null | undefined, korinish: number | null | undefined, smetaKorinishmi = false): number | null {
  return smetaKorinishmi ? yaxlit2(yaxlit) : yaxlitKorinish(yaxlit, smeta, korinish);
}
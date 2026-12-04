/**
 * Yagona sessiya tekshiruvi (INTRO-TEZLIK-20261203). `/api/sessiya` bir yuklamada bir necha joydan so'raladi
 * (kirish sahifasi, ilova qulfi, admin qobig'i) — har biri alohida yuborsa, bosim ko'payadi va javob sekin bo'lganda
 * hammasi navbatda turadi. Bu modul: (1) kutilayotgan so'rovni BIRLASHTIRADI, (2) natijani qisqa muddat (SESSIYA_KESH_MS)
 * eslab qoladi, (3) so'rov SESSIYA_VAQT_MS dan oshsa uzadi (cheksiz «kutilmoqda» bo'lmasin).
 * Yengil modul: kirish sahifasi uni og'ir `api/hooks` ni tortmasdan import qiladi.
 */
export type SessiyaJavob = { ok: boolean; rol: string; email: string; yozaOladi: boolean; tugaydi: number };
export type SessiyaNatija =
  | { holat: 'bor'; sessiya: SessiyaJavob | null }
  | { holat: 'yoq' }
  | { holat: 'xato'; xato: string };

/** So'rov shundan uzoq tursa uziladi va «xato» bo'ladi (qayta urinish tugmasi ishlashi uchun). */
export const SESSIYA_VAQT_MS = 20_000;
/** Muvaffaqiyatli («bor» / «yoq») natija shuncha vaqt qayta ishlatiladi. */
export const SESSIYA_KESH_MS = 3_000;

let uchishda: { p: Promise<SessiyaNatija>; ac: AbortController } | null = null;
let kesh: { t: number; n: SessiyaNatija } | null = null;

/** Sinov va qo'lda tozalash uchun. */
export function sessiyaKeshiniTozala(): void {
  uchishda?.ac.abort();
  uchishda = null;
  kesh = null;
}

async function sorov(ac: AbortController): Promise<SessiyaNatija> {
  try {
    const r = await fetch('/api/sessiya', { signal: ac.signal });
    if (r.status === 401 || r.status === 403) return { holat: 'yoq' };
    if (!r.ok) return { holat: 'xato', xato: 'Server xatosi: ' + r.status };
    const sessiya = await (r.json() as Promise<SessiyaJavob>).catch(() => null);
    return { holat: 'bor', sessiya };
  } catch (e) {
    return { holat: 'xato', xato: ac.signal.aborted ? 'Server javob bermadi (vaqt tugadi)' : (e instanceof Error ? e.message : 'Tarmoq xatosi') };
  }
}

/** Sessiya holati. `yangi: true` — keshni o'tkazib, yangi so'rov (kirishdan keyin). Kutilayotgan so'rov bo'lsa unga ulanadi. */
export function sessiyaOl(opts: { yangi?: boolean } = {}): Promise<SessiyaNatija> {
  if (uchishda) return uchishda.p;
  if (!opts.yangi && kesh && Date.now() - kesh.t < SESSIYA_KESH_MS) return Promise.resolve(kesh.n);
  const ac = new AbortController();
  const taymer = setTimeout(() => ac.abort(), SESSIYA_VAQT_MS);
  const yozuv: { p: Promise<SessiyaNatija>; ac: AbortController } = {
    ac,
    p: sorov(ac).then((n) => {
      clearTimeout(taymer);
      if (uchishda === yozuv) { uchishda = null; kesh = n.holat === 'xato' ? null : { t: Date.now(), n }; }
      return n;
    }),
  };
  uchishda = yozuv;
  return yozuv.p;
}

/** «Qayta urinish»: osilib qolgan so'rovni uzib, keshni tashlab, yangisini boshlash uchun joyni bo'shatadi. */
export function sessiyaQaytaOl(): void {
  sessiyaKeshiniTozala();
}

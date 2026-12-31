/**
 * akt-hajm.ts — AOSR hajmi ↔ fakt hajmi (sof mantiq, tarmoq/UI yo'q, pul yo'q).
 *   yetarli — aktlardagi ma'lum hajm faktga teng; kam — fakt aktdan keyin o'sgan (qolgan hajmga akt kerak);
 *   ortiq — fakt akt hajmidan pastga tushgan (tuzatish/storno, to'liq qaytarish ham); nomalum — bog'da hajm yozilmagan (NULL).
 * NULL hech qachon 0 yoki «joyida» deb olinmaydi. Bu yerda hech narsa yozilmaydi — faqat belgi. Serverda tasdiqlangan akt bog'i qulflangan;
 * qog'ozda imzolangan (qogoz) akt hajmini AOSR sahifasida tuzatish mumkin (reestrga ko'chirishdagi xato uchun), auditga yoziladi.
 * Operator tasdig'i (`eski`): hajmsiz eski aktlar jami qancha yopgani; faqat AYNAN shu aktlar hajmsiz turganda kuchda (server: _t2_aosr_eski_hajm_v1).
 */
export type AktHajmHolat = 'yetarli' | 'kam' | 'ortiq' | 'nomalum';
export type AktHajm = {
  holat: AktHajmHolat; fakt: number;
  /** Hajmi ma'lum aktlar yig'indisi; birortasi ham ma'lum bo'lmasa — null (0 emas). */
  akt: number | null;
  /** fakt − akt: kam — musbat, ortiq — manfiy; nomalum — null. */
  farq: number | null;
  /** Hajmi yozilmagan bog'lar soni va shu aktlar. */
  hajmsiz: number[];
  aktlar: number[];
  /** Qolgan hajmga akt qoralamasi: faqat `kam` va birorta ham hajmsiz bog' bo'lmasa (avto-qoralamalar ham hisobda). */
  qoralamaMumkin: boolean;
  /** Hajmi yozilgan avto-qoralamalar (yig'indiga kirmaydi): bor bo'lsa oldingi hajm qayta so'ralmaydi. */
  qoralamalar?: number[];
  /** Shu qoralamalardagi hajm jami. */
  qoralamaHajm?: number;
  /** Hajmsiz eski aktlar bo'yicha operator tasdiqlagan hajm (`akt` ichida). */
  tasdiq?: number;
};
/** qator → tasdiqlar, yangisi oldinda. */
export type EskiHajm = ReadonlyMap<number, ReadonlyArray<{ hajm: number; aktlar: readonly number[] }>>;

/**
 * Hajm shovqini: smeta birligi «1000 m3» bo'lsa 0,0005 = 500 litr EMAS, yarim kub — farq hisoblanadi. Faqat suzuvchi nuqta/6-xona qoldig'i
 * tashlanadi. Serverdagi t2_aosr_asos_qoralama_v1 bilan bir xil: max(0.000001; hajm × 1e-9).
 */
export const hajmShovqini = (hajm: number): number => Math.max(1e-6, Math.abs(hajm) * 1e-9);
/** Eski akt matnlari 3 xonagacha yaxlitlangan: faqat nisbatan arzimas (0,1 % gacha) farq yaxlitlash deb olinadi. */
const matnYaxlitlandi = (matn: number, fakt: number): boolean => { const d = Math.abs(matn - fakt); return d <= hajmShovqini(fakt) || (d <= 0.0005 + 1e-9 && d <= Math.abs(fakt) * 0.001); };

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const son = (x: unknown): number | null => (x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x));

/** Bitta ish: fakt hajmi va aktlardagi hajmlar. Ma'lum yig'indi faktni yopsa, hajmsiz akt xulosani o'zgartirmaydi (hajm manfiy bo'lmaydi). */
export function aktHajmHolati(fakt: number, hajmlar: readonly (number | null)[]): Pick<AktHajm, 'holat' | 'akt' | 'farq'> {
  const malum = hajmlar.filter((h): h is number => h != null);
  const akt = malum.length ? r6(malum.reduce((s, h) => s + h, 0)) : null;
  const farq = r6(fakt - (akt ?? 0)), shovqin = hajmShovqini(fakt);
  if (akt != null && farq < -shovqin) return { holat: 'ortiq', akt, farq };
  if (akt != null && Math.abs(farq) <= shovqin) return { holat: 'yetarli', akt, farq: 0 };
  if (malum.length < hajmlar.length || akt == null) return { holat: 'nomalum', akt, farq: null };
  return { holat: 'kam', akt, farq };
}

type Akt = { id: number; holat: string; tur?: string | null; qoralama?: boolean };
/** Yashirin ish aktimi: oraliq qabul, sinov va o'rnatish aktlari AOSR o'rnini bosmaydi. Tur berilmasa (eski o'qish) — AOSR. */
export const aosrTurimi = (a: { tur?: string | null }): boolean => a.tur == null || a.tur === 'aosr';

export type AktHajmKirish = {
  aktlar: readonly Akt[];
  bog: ReadonlyMap<number, readonly number[]>;
  /** akt → qator → hajm. null/undefined — o'qilmadi: hech qanday xulosa chiqarilmaydi. */
  hajm: ReadonlyMap<number, ReadonlyMap<number, number | null>> | null | undefined;
  /** Fakti bor ISH qatorlari. */
  qamrov: readonly { qator_id: number; fakt_hajm: number }[];
  /** Joriy smetadagi ish (bl) qatorlari: qamrovda yo'q bo'lsa — fakti to'liq qaytarilgan. Eski smeta qatori bu yerda yo'q — belgi qo'yilmaydi. */
  faolIshlar?: ReadonlySet<number>;
  eski?: EskiHajm | null;
};
export type AktHajmXarita = { qator: Map<number, AktHajm>; akt: Map<number, Record<Exclude<AktHajmHolat, 'yetarli'>, number[]>> };

/** Joriy smetadagi ish (bl) qatorlari. `sbQatorMetaOl` gateway orqali faqat faol versiyani beradi — eski qator fakti yangi qatorda bo'lishi mumkin. */
export const faolIshQatorlari = (meta: readonly { id: number; tur: string | null; nom: string | null }[]): Map<number, { nom: string | null }> =>
  new Map(meta.filter((m) => m.tur === 'bl').map((m) => [m.id, { nom: m.nom }] as const));

/** Ish qatorlari va aktlar bo'yicha hajm holati. `aktlar` ichida qoralama belgisi bori yig'indiga kirmaydi (lekin yangi qoralamani to'xtatadi). */
export function aktHajmlari(p: AktHajmKirish): AktHajmXarita {
  const out: AktHajmXarita = { qator: new Map(), akt: new Map() };
  if (!p.hajm) return out;
  const qatorAkt = new Map<number, Array<{ id: number; h: number | null; q: boolean }>>();
  for (const a of p.aktlar) {
    if (a.holat === 'bekor' || !aosrTurimi(a)) continue;
    for (const q of p.bog.get(a.id) ?? []) {
      const l = qatorAkt.get(q) ?? [];
      l.push({ id: a.id, h: p.hajm.get(a.id)?.get(q) ?? null, q: !!a.qoralama });
      qatorAkt.set(q, l);
    }
  }
  const fakt = new Map(p.qamrov.map((c) => [c.qator_id, Number(c.fakt_hajm)] as const));
  for (const [q, hamma] of qatorAkt) {
    const l = hamma.filter((x) => !x.q);
    if (!l.length) continue;
    let f = fakt.get(q);
    if (f == null) {
      if (!p.faolIshlar?.has(q) || !l.some((x) => (x.h ?? 0) > 0)) continue;
      f = 0; // smetada bor, fakti qolmagan: akt hajmi asossiz qoldi
    }
    if (!Number.isFinite(f) || f < 0) continue; // minus qator — akt hajmi bilan solishtirilmaydi
    const nomalumlar = hamma.filter((x) => x.h == null).map((x) => x.id);
    const tasdiq = nomalumlar.length ? p.eski?.get(q)?.find((e) => e.aktlar.length === nomalumlar.length && nomalumlar.every((id) => e.aktlar.includes(id)))?.hajm : undefined;
    const h = aktHajmHolati(f, tasdiq == null ? l.map((x) => x.h) : [...l.map((x) => x.h).filter((x) => x != null), tasdiq]);
    const hajmsiz = tasdiq == null ? l.filter((x) => x.h == null).map((x) => x.id) : [];
    out.qator.set(q, { ...h, fakt: f, hajmsiz, aktlar: l.map((x) => x.id), qoralamaMumkin: h.holat === 'kam' && (tasdiq != null || !nomalumlar.length), ...(tasdiq != null ? { tasdiq } : {}),
      ...(hamma.some((x) => x.q && x.h != null) ? { qoralamalar: hamma.filter((x) => x.q && x.h != null).map((x) => x.id), qoralamaHajm: r6(hamma.reduce((j, x) => j + (x.q ? x.h ?? 0 : 0), 0)) } : {}) });
    if (h.holat === 'yetarli') continue;
    /* «Noma'lum» faqat hajmi yozilmagan aktning o'zida ko'rinadi; kam/ortiq — hajmi bor hamma aktda. */
    for (const x of l) {
      if ((h.holat === 'nomalum') !== (x.h == null)) continue;
      const r = out.akt.get(x.id) ?? { kam: [], ortiq: [], nomalum: [] };
      r[h.holat].push(q); out.akt.set(x.id, r);
    }
  }
  return out;
}

/* ── Aktning o'z matnidagi hajm ──────────────────────────────────── */
const bosliq = (s: string | null | undefined) => String(s ?? '').replace(/[ \t]+/g, ' ').trim();
const birlikKalit = (s: string | null | undefined) => String(s ?? '').replace(/[\s.\u00a0]/g, '').toLowerCase().replace(/³/g, '3').replace(/²/g, '2');

/**
 * Akt 1-bandidagi «Ish nomi — 12,5 м3» satridan shu aktda KO'RSATILGAN hajm. Satr yo'q, birlik boshqa yoki son o'qilmasa — null.
 * Eski matnlar 3 xonagacha yaxlitlangan: farq yaxlitlashdan bo'lsa, faktning aniq qiymati olinadi; 0,001 bilan 0,0014 — har xil hajm.
 */
export function aktdagiHajmlar(ishTavsifi: string | null | undefined, ishlar: readonly { qator_id: number; nom: string | null; birlik: string | null; fakt_hajm: number | null }[]): Map<number, number | null> {
  const satrlar = String(ishTavsifi ?? '').split(/\r?\n/).map(bosliq);
  const band = new Set<number>();
  const out = new Map<number, number | null>();
  for (const c of ishlar) {
    const bosh = `${bosliq(c.nom)} — `;
    let h: number | null = null;
    for (const [i, s] of satrlar.entries()) {
      if (band.has(i) || !bosliq(c.nom) || !s.startsWith(bosh)) continue;
      band.add(i);
      const m = /^(\d[\d\u00a0\u202f]*(?:[.,]\d+)?)(.*)$/.exec(s.slice(bosh.length));
      if (m && birlikKalit(m[2]) === birlikKalit(c.birlik)) h = son(m[1].replace(/[\u00a0\u202f]/g, '').replace(',', '.'));
      break;
    }
    const f = son(c.fakt_hajm);
    out.set(c.qator_id, h != null && f != null && matnYaxlitlandi(h, f) ? f : h);
  }
  return out;
}

/** Qoralama matni uchun: hajmi ma'lum aktlar bor ishda faktning o'zi emas, AKTSIZ QOLGAN qismi yoziladi (bir hajm ikki aktga tushmasin). */
export const qolganHajmBilan = <T extends { qator_id: number; fakt_hajm: number }>(q: readonly T[], x: AktHajmXarita): T[] =>
  q.map((c) => { const h = x.qator.get(c.qator_id); return h?.qoralamaMumkin && h.farq != null ? { ...c, fakt_hajm: h.farq } : c; });

/** Server qamrovi har tur aktni «akt bor» deydi: faqat AOSR bo'lmagan aktga bog'langan ish — AOSR siz. Bog'i o'qilmagan qator o'zgarmaydi. */
export function aosrQamrovi<T extends { qator_id: number; akt_bor: boolean; akt_holat?: string | null }>(qamrov: readonly T[], aktlar: readonly Akt[], bog: ReadonlyMap<number, readonly number[]>): T[] {
  const aosrli = new Set<number>(); const boshqa = new Set<number>();
  for (const a of aktlar) {
    if (a.holat === 'bekor') continue;
    for (const q of bog.get(a.id) ?? []) (aosrTurimi(a) ? aosrli : boshqa).add(q);
  }
  return qamrov.map((c) => (c.akt_bor && boshqa.has(c.qator_id) && !aosrli.has(c.qator_id) ? { ...c, akt_bor: false, akt_holat: null } : c));
}

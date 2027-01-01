/**
 * lib/hr/zanjir.ts — brigada → naryad → tabel → oylik zanjirining sof mantiqi (tarmoq yo'q).
 * Hammasi KO'RINISH (preview): bazaga faqat foydalanuvchi mavjud yozuv tugmasini bosganda yoziladi.
 * Pul yig'indisi va yaxlitlash — faqat hisob-yadro; noma'lum — null (0 emas).
 */
import { yaxlit2, yigindi2 } from '../hisob-yadro';
import { qatorSurati, type FaktHozir, type Naryad } from '../naryad';
import type { SmetaQator } from '../ish-kartasi';
import type { MDavomat, KelmaslikSabab } from '../quruvchi/maydon';
import type { HrKun } from '../../api/t2-hr';
import { bayramlarYil, type TabelBelgi } from './hisob';

/* ───────── Tabel: obyekt davomatidan ───────── */
const SABAB_BELGI: Partial<Record<KelmaslikSabab, TabelBelgi>> = { kasal: 'B', tatil: 'O', otgul: 'D', sababsiz: 'N' };

/**
 * Obyekt davomatidan oylik tabel taklifi: faqat BO'SH katakka. Kelgan kun (soat > 0) — K (boshqa obyektdagi 0 soatdan ustun).
 * «Boshqa obyektda», «ob-havo» — belgi qo'yilmaydi (taxmin qilinmaydi).
 */
export function davomatdanTabel(davomat: readonly MDavomat[], oy: string, mavjud: (kadrId: number) => Record<string, string>): Record<number, Record<string, string>> {
  const yangi = new Map<number, Map<string, TabelBelgi>>();
  for (const d of davomat) {
    if (!d.sana.startsWith(oy)) continue;
    const b: TabelBelgi | undefined = d.soat > 0 ? 'K' : d.sabab ? SABAB_BELGI[d.sabab] : undefined;
    if (!b) continue;
    const kun = String(Number(d.sana.slice(8, 10)));
    const m = yangi.get(d.kadr_id) ?? new Map<string, TabelBelgi>();
    if (b === 'K' || !m.has(kun)) m.set(kun, b);
    yangi.set(d.kadr_id, m);
  }
  const r: Record<number, Record<string, string>> = {};
  for (const [kadr, m] of yangi) {
    const bor = mavjud(kadr);
    const qosh = [...m].filter(([kun]) => !bor[kun]);
    if (qosh.length) r[kadr] = { ...bor, ...Object.fromEntries(qosh) };
  }
  return r;
}

/** Oydagi standart bayramlar kalendarda hali belgilanmagan (istisno ham yo'q) — bir bosishda qo'shish uchun. */
export function yetishmayotganBayramlar(oy: string, kunlar: readonly HrKun[], istisnolar: ReadonlyArray<{ sana: string }>): Array<{ sana: string; nom: string }> {
  return bayramlarYil(Number(oy.slice(0, 4))).filter((b) => {
    if (!b.sana.startsWith(oy) || istisnolar.some((i) => i.sana === b.sana)) return false;
    const k = kunlar.find((x) => x.sana === b.sana);
    return !!k && k.tur5 !== 'bayram' && k.tur6 !== 'bayram';
  });
}

/* ───────── Naryad takliflari: smeta va faktdan ───────── */
export type TaklifRejim = 'qolgan' | 'bajarilgan';
export type NaryadTaklif = {
  q: SmetaQator; hajm: number; faktBoshida: number | null;
  normaSoat: number | null; mehnat: number | null; mehnatBirlik: number | null;
};

const r6 = (x: number) => Number(x.toFixed(6));

/** Mavjud (bekor qilinmagan) naryadlardagi hajm: qator_id → {jami, ochiq (hali qabul qilinmagan)}. Faqat mehnat satrlari. */
export function naryaddagiHajm(naryadlar: readonly Naryad[]): Map<number, { jami: number; ochiq: number }> {
  const m = new Map<number, { jami: number; ochiq: number }>();
  for (const n of naryadlar) {
    if (n.holat === 'bekor') continue;
    for (const q of n.qatorlar) {
      if (q.qator_id == null || q.kat !== 'ЧЕЛ') continue;
      const h = q.qabul_hajm ?? q.bajarilgan_hajm ?? q.hajm;
      const e = m.get(q.qator_id) ?? { jami: 0, ochiq: 0 };
      e.jami = r6(e.jami + h);
      if (n.holat === 'berildi' || n.holat === 'bajarildi') e.ochiq = r6(e.ochiq + h);
      m.set(q.qator_id, e);
    }
  }
  return m;
}

/**
 * «qolgan»: smeta − fakt − ochiq naryaddagi hajm (bajariladigan ish).
 * «bajarilgan»: fakt − naryadga tushgan hajm (bajarilgan, naryadsiz ish). Bunda fakt_boshida = fakt − hajm: qabulda fakt IKKINCHI MARTA yozilmaydi.
 * Smetada mehnat (ЧЕЛ) resursi bo'lmagan yoki hajmi noma'lum ish taklif qilinmaydi.
 */
export function naryadTakliflari(qatorlar: readonly SmetaQator[], fakt: ReadonlyMap<number, FaktHozir>, naryadda: ReadonlyMap<number, { jami: number; ochiq: number }>, rejim: TaklifRejim): NaryadTaklif[] {
  const out: NaryadTaklif[] = [];
  for (const q of qatorlar) {
    const f = fakt.get(q.id);
    const faktHajm = f?.fakt_hajm ?? null;
    const smetaHajm = f?.smeta_hajm ?? q.hajm ?? null;
    const n = naryadda.get(q.id) ?? { jami: 0, ochiq: 0 };
    let hajm: number;
    if (rejim === 'qolgan') {
      if (smetaHajm == null) continue;
      hajm = r6(smetaHajm - (faktHajm ?? 0) - n.ochiq);
    } else {
      if (faktHajm == null) continue;
      hajm = r6(faktHajm - n.jami);
    }
    if (!(hajm > 0)) continue;
    const s = qatorSurati(q, hajm);
    if (s.norma_chel_soat == null && s.smeta_mehnat_birlik == null) continue;
    out.push({
      q, hajm, faktBoshida: rejim === 'qolgan' ? faktHajm : faktHajm == null ? null : r6(faktHajm - hajm),
      normaSoat: s.norma_chel_soat, mehnatBirlik: s.smeta_mehnat_birlik,
      mehnat: s.smeta_mehnat_birlik == null ? null : yaxlit2(s.smeta_mehnat_birlik * hajm),
    });
  }
  return out.sort((a, b) => (b.mehnat ?? -1) - (a.mehnat ?? -1));
}

/** Taklif hajmini kamaytirish: mehnat va chel-soat shu hajmdan qayta olinadi (formula yuqoridagi bilan bir xil). */
export function taklifHajmi(x: NaryadTaklif, hajm: number, rejim: TaklifRejim): NaryadTaklif {
  if (!(hajm > 0) || hajm >= x.hajm) return x;
  const s = qatorSurati(x.q, hajm);
  return {
    ...x, hajm, faktBoshida: rejim === 'qolgan' || x.faktBoshida == null ? x.faktBoshida : r6(x.faktBoshida + x.hajm - hajm),
    normaSoat: s.norma_chel_soat, mehnat: x.mehnatBirlik == null ? null : yaxlit2(x.mehnatBirlik * hajm),
  };
}

/** Brigada davrda taxminan necha chel-soat ishlaydi: kishi × (yakshanbasiz kunlar) × 8. */
export function brigadaSigimi(kishi: number, dan: string, gacha: string): number {
  let kun = 0;
  for (let s = Date.parse(`${dan}T00:00:00Z`), i = 0; s <= Date.parse(`${gacha}T00:00:00Z`) && i < 400; s += 86_400_000, i++) if (new Date(s).getUTCDay() !== 0) kun++;
  return kishi * kun * 8;
}

/* ───────── Brigada ichida taqsimlash ───────── */
export type TaqsimUsul = 'teng' | 'soat' | 'ktu';
export const TAQSIM_NOMI: Record<TaqsimUsul, string> = { teng: 'Teng', soat: 'Ishlagan soat bo‘yicha', ktu: 'Koeffitsient (KTU) bo‘yicha' };
export type TaqsimAzo = { kadr_id: number; soat: number | null; ktu: number };

/** Davr ichida har kadrning obyektdagi soati. Yozuv umuman yo'q kadr — null (0 emas). */
export function davrSoati(davomat: readonly MDavomat[], dan: string | null, gacha: string | null): Map<number, number> {
  const m = new Map<number, number>();
  for (const d of davomat) {
    if ((dan && d.sana < dan) || (gacha && d.sana > gacha)) continue;
    m.set(d.kadr_id, r6((m.get(d.kadr_id) ?? 0) + d.soat));
  }
  return m;
}

/** Vazn bo'yicha taqsimot; yig'indi aniq saqlanadi (qoldiq oxirgi nolmas vaznga). Vazn yo'q / summa noma'lum — hamma null. */
export function taqsimla(jami: number | null, vaznlar: ReadonlyArray<number | null>): Array<number | null> {
  const jamiVazn = vaznlar.reduce<number>((s, v) => s + (v ?? 0), 0);
  if (jami == null || !(jamiVazn > 0) || vaznlar.some((v) => v != null && (v < 0 || !Number.isFinite(v)))) return vaznlar.map(() => null);
  let oxirgi = -1;
  vaznlar.forEach((v, i) => { if ((v ?? 0) > 0) oxirgi = i; });
  const out: number[] = vaznlar.map((v, i) => (i === oxirgi ? 0 : yaxlit2(jami * (v ?? 0) / jamiVazn)));
  out[oxirgi] = yaxlit2(jami - yigindi2(out));
  return out;
}

/** Uch variant yonma-yon. Soat yozilmagan bo'lsa «soat» varianti null; KTU soatga ko'paytiriladi (soat bor bo'lsa). */
export function taqsimVariantlari(jami: number | null, azolar: readonly TaqsimAzo[]): Record<TaqsimUsul, Array<number | null>> & { ktuSoatBilan: boolean } {
  const soatBor = azolar.some((a) => (a.soat ?? 0) > 0);
  return {
    teng: taqsimla(jami, azolar.map(() => 1)),
    soat: taqsimla(jami, azolar.map((a) => (soatBor ? a.soat ?? 0 : 0))),
    ktu: taqsimla(jami, azolar.map((a) => (soatBor ? r6((a.soat ?? 0) * a.ktu) : a.ktu))),
    ktuSoatBilan: soatBor,
  };
}

/* ───────── Tanlangan taqsimot: serverda (t2_maydon_naryad_taqsim); quyidagi qurilma xotirasi - faqat server hali yangilanmagan bo'lsa ───────── */
/** Server yozuvlaridan oy bo'yicha kadr -> naryad ulushi yig'indisi. Eskirgani (naryad keyin o'zgargan) qo'shilmaydi: qayta saqlanguncha summasi noma'lum. Qabul qilinmagan naryad (`qabul: false`) ham daromad emas. */
type ServerTaqsim = { oy: string; eskirgan?: boolean; qabul?: boolean; qatorlar: ReadonlyArray<{ kadr_id: number; summa: number }> };
export function serverUlushlari(taqsimlar: ReadonlyArray<ServerTaqsim>, oy: string): Map<number, number> {
  const m = new Map<number, number[]>();
  for (const x of taqsimlar) if (x.oy === oy && !x.eskirgan && x.qabul !== false) for (const q of x.qatorlar) m.set(q.kadr_id, [...(m.get(q.kadr_id) ?? []), q.summa]);
  return new Map([...m].map(([k, v]) => [k, yigindi2(v)]));
}
/** Shu oyda ulushi eskirgan (naryad summasi keyin o'zgargan) odamlar. */
export const eskirganUlushlar = (taqsimlar: ReadonlyArray<ServerTaqsim>, oy: string): Set<number> =>
  new Set(taqsimlar.filter((x) => x.oy === oy && x.eskirgan && x.qabul !== false).flatMap((x) => x.qatorlar.map((q) => q.kadr_id)));

export type TaqsimYozuv = { oy: string; usul: TaqsimUsul; raqam: string; ulush: Record<string, number> };
type Ombor = Pick<Storage, 'getItem' | 'setItem'> | null;
const kalit = (kid: number) => `qurai.hr.taqsimot.${kid}`;
export const standartOmbor = (): Ombor => (typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage);

export function taqsimotlarOl(kid: number, ombor: Ombor = standartOmbor()): Record<string, TaqsimYozuv> {
  try {
    const x = JSON.parse(ombor?.getItem(kalit(kid)) ?? '{}') as unknown;
    return x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, TaqsimYozuv>) : {};
  } catch { return {}; }
}
export function taqsimotYoz(kid: number, naryadId: number, y: TaqsimYozuv, ombor: Ombor = standartOmbor()): void {
  try { ombor?.setItem(kalit(kid), JSON.stringify({ ...taqsimotlarOl(kid, ombor), [naryadId]: y })); } catch { /* xotira to'la — ko'rinish saqlanmaydi */ }
}
/** Oy bo'yicha kadr → naryad ulushi yig'indisi. */
export function oyUlushlari(kid: number, oy: string, ombor: Ombor = standartOmbor()): Map<number, number> {
  const m = new Map<number, number[]>();
  for (const y of Object.values(taqsimotlarOl(kid, ombor))) {
    if (!y || y.oy !== oy || !y.ulush) continue;
    for (const [k, v] of Object.entries(y.ulush)) if (Number.isFinite(v)) m.set(Number(k), [...(m.get(Number(k)) ?? []), v]);
  }
  return new Map([...m].map(([k, v]) => [k, yigindi2(v)]));
}
export const naryadOyi = (n: Pick<Naryad, 'davr_dan' | 'davr_gacha' | 'yaratildi'>): string => (n.davr_gacha ?? n.davr_dan ?? n.yaratildi ?? '').slice(0, 7);

/* ───────── Hisob varaqasi ───────── */
export type VaraqaQator = {
  kadr_id: number; ism: string; lavozim: string | null; baza_turi: 'oylik' | 'kunlik' | 'donabay'; baza_summa: number | null;
  norma_kun: number; kun_ishlagan: number | null; baza: number | null; kpi_f2_qollandi?: number | null; kpi_f2?: number | null;
  bonus: number; jarima: number; hisoblangan: number | null; ndfl_foiz: number | null; inps_foiz: number | null;
  ndfl: number | null; inps: number | null; sof: number | null; naryad_summa?: number | null;
};

/** Naryad puli: tanlangan taqsimot bo'lsa shu ulush, aks holda serverdagi (ustaga yozilgan) naryad summasi. Taqsimot eskirgan bo'lsa butun naryad summasi uning o'rniga chiqmaydi: noma'lum. */
export const naryadUlushi = (q: VaraqaQator, ulush: number | null | undefined, eskirgan = false): number | null => ulush ?? (eskirgan ? null : q.naryad_summa ?? null);

/** Jami daromad = tabel bo'yicha hisoblangan + naryad puli. Tabel qismi noma'lum — jami ham noma'lum. */
export const jamiDaromad = (q: VaraqaQator, ulush: number | null | undefined, eskirgan = false): number | null =>
  (q.hisoblangan == null ? null : yigindi2([q.hisoblangan, naryadUlushi(q, ulush, eskirgan)]));

/** To'lov turi variantlari yonma-yon: vaqtbay (stavka × tabel), donabay (naryad), aralash (ikkalasi). Soliqsiz, hisoblangan summa. */
export function tolovVariantlari(q: VaraqaQator, ulush: number | null | undefined, eskirgan = false): Array<{ kod: 'vaqtbay' | 'donabay' | 'aralash'; summa: number | null; joriy: boolean }> {
  const vaqt = q.baza_turi === 'donabay' ? null : q.baza;
  const dona = naryadUlushi(q, ulush, eskirgan);
  const joriy = q.baza_turi === 'donabay' ? 'donabay' : (dona ?? 0) > 0 ? 'aralash' : 'vaqtbay';
  return ([
    ['vaqtbay', vaqt], ['donabay', dona], ['aralash', vaqt == null || dona == null ? null : yigindi2([vaqt, dona])],
  ] as const).map(([kod, summa]) => ({ kod, summa, joriy: kod === joriy }));
}

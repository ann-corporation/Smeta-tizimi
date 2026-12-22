/**
 * hujjat-katalog/tanlov.ts - uzun ro'yxatni oddiy saqlaydigan sof mantiq: «oxirgi / tez-tez ishlatilganlar» birinchi, qolgani guruhlangan,
 * qidiruv (lotin/kirill farqsiz) har qanday tilda; «Boshqa» doim oxirida qoladi. UI (select/combobox) shu natijani chizadi.
 */
import { qidiruvTayyorla } from '../qidiruv-normalizatsiya';
import { GURUHLAR, HUJJAT_TURLARI_KATALOG, hujjatKodi, type HujjatTuriYozuv, type Til } from './turlar';
import { MATERIAL_DARAXT, materialKodi } from '../material-katalog/daraxt';

export type TanlovBandi = { kod: string; nom: string; izoh?: string };
export type TanlovGuruhi = { kod: string; nom: string; bandlar: TanlovBandi[] };

export type TanlovSoz = {
  til?: Til;
  qidiruv?: string;
  /** Oxirgi ishlatilgan kodlar (eng yangisi birinchi): eski kod ham bo'lishi mumkin, asosiyga keltiriladi. */
  oxirgilar?: readonly string[];
  /** Kod -> ishlatilgan soni (tez-tez ishlatilganlar uchun). */
  chastota?: Readonly<Record<string, number>>;
  /** Oxirgi/tez-tez guruhi uzunligi (default 6). */
  tepaSoni?: number;
  /** Faqat hujjat tanlovi: shu guruhlar bilan cheklash (bo'sh/yo'q = hammasi). */
  guruhlar?: readonly string[];
};

function tepaTanla(kodlar: string[], p: TanlovSoz, mavjud: (k: string) => boolean): string[] {
  const n = p.tepaSoni ?? 6;
  const out: string[] = [];
  for (const k of p.oxirgilar ?? []) { const a = mavjud(k) ? k : null; if (a && !out.includes(a)) out.push(a); }
  const ch = Object.entries(p.chastota ?? {}).filter(([k, v]) => v > 0 && kodlar.includes(k)).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  for (const k of ch) if (!out.includes(k)) out.push(k);
  return out.slice(0, n);
}

/** Hujjat turi tanlovi: [Oxirgi/tez-tez] + guruhlar (qidiruv bo'lsa faqat mos bandlar; bo'sh guruh tushiriladi). */
export function hujjatTanlovi(p: TanlovSoz = {}): TanlovGuruhi[] {
  const til = p.til ?? 'uz';
  const mos = qidiruvTayyorla(p.qidiruv ?? '');
  const matn = (t: HujjatTuriYozuv) => `${t.nom.uz} ${t.nom.ru} ${t.nom.en} ${t.kod} ${t.eski.join(' ')}`;
  const royxat = HUJJAT_TURLARI_KATALOG.filter((t) => (!p.guruhlar?.length || p.guruhlar.includes(t.guruh)) && mos(matn(t)));
  const kodlar = royxat.map((t) => t.kod);
  const band = (t: HujjatTuriYozuv): TanlovBandi => ({ kod: t.kod, nom: t.nom[til] });
  const out: TanlovGuruhi[] = [];
  if (!(p.qidiruv ?? '').trim()) {
    const tepa = tepaTanla(kodlar, { ...p, oxirgilar: (p.oxirgilar ?? []).map((k) => hujjatKodi(k) ?? '') }, (k) => !!k && kodlar.includes(k));
    if (tepa.length) out.push({ kod: '_oxirgi', nom: til === 'ru' ? 'Недавние' : til === 'en' ? 'Recent' : 'Oxirgi ishlatilganlar', bandlar: tepa.map((k) => band(royxat.find((t) => t.kod === k)!)) });
  }
  for (const gr of GURUHLAR) {
    const b = royxat.filter((t) => t.guruh === gr.kod).map(band);
    if (b.length) out.push({ kod: gr.kod, nom: gr.nom[til], bandlar: b });
  }
  return out;
}

/** Material kategoriyasi tanlovi: guruhlar, ichida kichik guruhlar (`guruh.kichik` kodi); «Boshqa» oxirida. */
export function materialTanlovi(p: TanlovSoz = {}): TanlovGuruhi[] {
  const til = p.til ?? 'uz';
  const mos = qidiruvTayyorla(p.qidiruv ?? '');
  const out: TanlovGuruhi[] = [];
  const hammasi: TanlovBandi[] = [];
  for (const gr of MATERIAL_DARAXT) {
    const bandlar = gr.kichik.filter((k) => mos(`${gr.nom.uz} ${gr.nom.ru} ${gr.nom.en} ${k.nom.uz} ${k.nom.ru} ${k.nom.en}`)).map((k) => ({ kod: `${gr.kod}.${k.kod}`, nom: k.nom[til], izoh: gr.nom[til] }));
    if (bandlar.length) { out.push({ kod: gr.kod, nom: gr.nom[til], bandlar }); hammasi.push(...bandlar); }
  }
  if (!(p.qidiruv ?? '').trim()) {
    const kodlar = hammasi.map((b) => b.kod);
    const tepa = tepaTanla(kodlar, { ...p, oxirgilar: (p.oxirgilar ?? []).map((k) => materialKodi(k) ?? '') }, (k) => !!k && kodlar.includes(k));
    if (tepa.length) out.unshift({ kod: '_oxirgi', nom: til === 'ru' ? 'Недавние' : til === 'en' ? 'Recent' : 'Oxirgi ishlatilganlar', bandlar: tepa.map((k) => hammasi.find((b) => b.kod === k)!) });
  }
  return out;
}

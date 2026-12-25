/**
 * jurnallar/taklif.ts — maxsus jurnal yozuvini tizimda BOR ma'lumotdan taklif qilish (sof funksiya, tarmoq yo'q).
 * Qoida (egasi): bor narsa qayta so'ralmaydi — tizim to'ldiradi, odam tekshiradi. Topilmagan maydon BO'SH qoladi (o'ylab topilmaydi).
 * Ish turi fakt qatorining NOMI bo'yicha aniqlanadi (smetada alohida «ish turi» belgisi yo'q) — shuning uchun bu taklif, avtomatik yozuv emas.
 */
import type { FaktYozuv, LabYozuv, MaterialYozuv } from '../ish-jurnali/yigish';
import type { JurnalTuri } from './turlar';

export type Boglam = { qator_id?: number; akt_id?: number; lab_id?: number; kirim_id?: number; manba_kalit?: string };
export type JurnalYozuv = {
  id: number; tur: JurnalTuri; sana: string; qiymatlar: Record<string, string | number>;
  qator_id: number | null; akt_id: number | null; lab_id: number | null; kirim_id: number | null; manba_kalit: string | null; versiya: number;
};
export type Taklif = { tur: JurnalTuri; sana: string; qiymatlar: Record<string, string | number>; boglam: Boglam & { manba_kalit: string }; manba: string };
export type TaklifManba = { fakt: readonly FaktYozuv[]; lab: readonly LabYozuv[]; material: readonly MaterialYozuv[]; yozuvlar: readonly JurnalYozuv[] };

const BETON = /бетон/i;
const YIGMA = /сборн|монтаж|установк|разборк|демонтаж|сверл|резк/i;
/* Bo'lak so'z bilan taklif qilinmaydi: ankerlash/teshik ishlari va g'isht-blok terish betonlash emas; pardoz (plitka, gipsokarton, shift) montaj emas. */
/* «по бетону» — beton YUZASIDAGI ish (suvoq, bo'yoq), betonlash emas; izolyatsiya va dyubel otish ham betonlash emas. */
const BETON_EMAS = /анкер|болт|закладн|отверст|штраб|кладк|плитк|плиточ|облицов|керам|штукатур|шпатл|окраск|огрунтов|дюбел|пристрел|минеральноват|минеральной ват|woolan|изоляци[яи] (покрыт|перекрыт|кровл|стен)|по бетону/i;
const PARDOZ = /плитк|плиточ|облицов|керам|гипсокарт|подвесн|потолк|утепл|теплоизол|анкер|болт/i;
const QOIDA: Record<Exclude<JurnalTuri, 'beton_parvarish'>, (nom: string) => boolean> = {
  beton: (n) => BETON.test(n) && !YIGMA.test(n) && !BETON_EMAS.test(n),
  payvand: (n) => /сварк|сварн|сваривани/i.test(n),
  montaj: (n) => !PARDOZ.test(n) && /монтаж|установк/i.test(n) && /конструкц|балк|балок|плит|колонн|ферм|прогон|панел|лестнич|перемыч/i.test(n),
  qoziq: (n) => /(^|[^а-яё])сва(я|и|й|е|ю)(ми|х|м)?([^а-яё]|$)|свайн|свае/i.test(n),
  antikor: (n) => /антикорроз|огрунтовк|окраск[а-яё]*[^.]*металл|защит[а-яё]*[^.]*от коррози/i.test(n),
};

/** «100 м3», «м³», «10 шт» → ko'paytuvchi va toza birlik. Birlik tanilmasa null. */
export function birlikOqi(birlik: string | null): { k: number; b: 'm3' | 'm2' | 'm' | 't' | 'dona' } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)?\s*(.+?)\s*\.?\s*$/.exec((birlik ?? '').toLowerCase());
  if (!m) return null;
  const k = m[1] ? Number(m[1].replace(',', '.')) : 1;
  const s = m[2].replace(/\s+/g, '').replace(/\.$/, '');
  const b = /^(м3|м³|куб\.?м|м\.куб|m3)$/.test(s) ? 'm3' : /^(м2|м²|кв\.?м|м\.кв|m2)$/.test(s) ? 'm2' : /^(м|пог\.?м|п\.м)$/.test(s) ? 'm' : /^(т|тн|тонна)$/.test(s) ? 't' : /^(шт|штук|дона|компл)$/.test(s) ? 'dona' : null;
  return b && Number.isFinite(k) && k > 0 ? { k, b } : null;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const miqdor = (f: FaktYozuv, b: 'm3' | 'm2' | 't' | 'dona'): number | undefined => {
  const o = birlikOqi(f.birlik);
  return o && o.b === b ? r3(f.hajm * o.k) : undefined;
};
/** Beton klassi/markasi nomdan: «В25», «B7,5», «М200». Yo'q bo'lsa undefined. */
export function betonMarkasi(nom: string): string | undefined {
  const b = /(^|[^0-9A-Za-zА-Яа-яЁё])([ВB])\s?-?(\d{1,2}(?:[.,]\d)?)(?![0-9])/.exec(nom);
  if (b) return `В${b[3].replace(',', '.')}`;
  const m = /(^|[^0-9A-Za-zА-Яа-яЁё])[МM]\s?-?(\d{2,3})(?![0-9])/.exec(nom);
  return m ? `М${m[2]}` : undefined;
}
const toza = (x: Record<string, string | number | undefined | null>): Record<string, string | number> =>
  Object.fromEntries(Object.entries(x).filter(([, v]) => v != null && v !== '')) as Record<string, string | number>;

/** Shu kun uchun yagona mos protokol bo'lsagina bog'lanadi (bir nechta bo'lsa — odam tanlaydi). */
function protokol(lab: readonly LabYozuv[], sana: string, tur: string): LabYozuv | undefined {
  const x = lab.filter((l) => l.sana?.slice(0, 10) === sana && l.sinovTuri === tur);
  return x.length === 1 ? x[0] : undefined;
}

export function takliflar(tur: JurnalTuri, m: TaklifManba): Taklif[] {
  const bor = new Set(m.yozuvlar.filter((y) => y.tur === tur && y.manba_kalit).map((y) => y.manba_kalit!));
  const out: Taklif[] = [];
  if (tur === 'beton_parvarish') {
    // Parvarish jurnali beton jurnalidagi yozuvdan boshlanadi: konstruksiya, hajm, quyilgan sana.
    for (const y of m.yozuvlar) {
      if (y.tur !== 'beton' || bor.has(`beton:${y.id}`)) continue;
      out.push({ tur, sana: y.sana, manba: 'Beton jurnali', qiymatlar: toza({ konstruksiya: y.qiymatlar.konstruksiya, hajm: y.qiymatlar.hajm, betonlash_sana: y.sana }),
        boglam: { manba_kalit: `beton:${y.id}`, qator_id: y.qator_id ?? undefined } });
    }
    return out;
  }
  for (const f of m.fakt) {
    if (f.hajm <= 0 || !QOIDA[tur](f.nom)) continue;
    const kalit = `fakt:${f.aktId ?? f.sana}:${f.qatorId}`;
    if (bor.has(kalit) || out.some((x) => x.boglam.manba_kalit === kalit)) continue;
    const boglam: Taklif['boglam'] = { manba_kalit: kalit, qator_id: f.qatorId, akt_id: f.aktId };
    let q: Record<string, string | number | undefined | null> = {};
    if (tur === 'beton') {
      const lp = protokol(m.lab, f.sana, 'beton');
      const kirim = m.material.filter((x) => x.sana === f.sana && BETON.test(x.nomi) && /смес|товарн|^бетон/i.test(x.nomi));
      const bitta = kirim.length === 1 ? kirim[0] : undefined;
      q = { konstruksiya: f.nom, hajm: miqdor(f, 'm3'), marka: betonMarkasi(f.nom) ?? lp?.marka ?? undefined, yetkazuvchi: bitta?.yetkazuvchi,
        protokol: lp ? `№ ${lp.raqam}` : undefined, mustahkamlik: lp?.natija };
      if (lp?.id) boglam.lab_id = lp.id;
      if (bitta?.id) boglam.kirim_id = bitta.id;
    } else if (tur === 'payvand') {
      const lp = protokol(m.lab, f.sana, 'payvand');
      q = { element: f.nom, chok: undefined, protokol: lp ? `№ ${lp.raqam}: ${lp.natija}` : undefined };
      if (lp?.id) boglam.lab_id = lp.id;
    } else if (tur === 'montaj') {
      q = { element: f.nom, soni: miqdor(f, 'dona'), massa: miqdor(f, 't') };
    } else if (tur === 'qoziq') {
      q = { izoh: `${f.nom}: ${f.hajm} ${f.birlik ?? ''}`.trim() };
    } else {
      q = { konstruksiya: f.nom, maydon: miqdor(f, 'm2') };
    }
    out.push({ tur, sana: f.sana, qiymatlar: toza(q), boglam, manba: 'Fakt' });
  }
  return out.sort((a, b) => a.sana.localeCompare(b.sana));
}

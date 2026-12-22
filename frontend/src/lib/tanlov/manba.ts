/**
 * tanlov/manba.ts - yagona tanlov (umumiy/ui/Tanlov.tsx) uchun manbalar: hujjat turi, material toifasi, kasb/lavozim, texnika, o'lchov birligi.
 * Har manba: bandlar (uz/ru/en + qidiruv sinonimlari), guruhlar va SAQLANGAN qiymatni kodga keltiruvchi `kodHal`
 * (eski kodlar, eski erkin matn nomlari shu orqali hal bo'ladi - saqlangan qiymatlar buzilmaydi).
 */
import { GURUHLAR, HUJJAT_TURLARI_KATALOG, hujjatKodi, hujjatNomi, type HujjatGuruh } from '../hujjat-katalog/turlar';
import { MATERIAL_DARAXT, materialKodi, materialNomi } from '../material-katalog/daraxt';
import { KASBLAR, KASB_GURUHLAR, kasbMatndan } from '../kasb/reestr';
import { TEXNIKALAR, TEXNIKA_GURUHLAR, ERP_ESKI_NOM, texnikaTopish } from '../texnika/reestr';
import { BIRLIKLAR, BIRLIK_OILALAR, ESKI_BIRLIK_KODLARI, AMALIY_KOD, birlikTopish } from '../birlik/reestr';
import type { Til3 } from '../variant/turi';

export type TanlovBandi = Til3 & {
  kod: string; guruh: string;
  /** Qo'shimcha qidiruv so'zlari (sinonim, eski kodlar). */
  sin?: string;
  /** Nom yonida qavsda (masalan birlik belgisi). */
  belgi?: Til3;
};
export type TanlovGuruhi = Til3 & { kod: string };
export type TanlovManba = {
  royxat: readonly TanlovBandi[];
  guruhlar: readonly TanlovGuruhi[];
  /** Saqlangan qiymat -> joriy kod (eski kod/nom ham); hal bo'lmasa null (erkin matn). */
  kodHal: (q: string | null | undefined) => string | null;
  /** Ro'yxatda bandi yo'q, lekin hal bo'ladigan qiymat uchun ko'rsatish nomi. */
  nomOl?: (q: string, til: 'uz' | 'ru' | 'en') => string;
  /** Doim ko'rsatiladigan «Ko'p ishlatiladigan» kodlar (oxirgilardan keyin). */
  odatiy?: readonly string[];
};

const guruhOl = <T extends { kod: string } & Til3>(g: readonly T[]): TanlovGuruhi[] => g.map((x) => ({ kod: x.kod, uz: x.uz, ru: x.ru, en: x.en }));

const hujjatKesh = new Map<string, TanlovManba>();
/** Hujjat turlari manbai; `guruhlar` bilan cheklash mumkin (bo'sh = hammasi). */
export function hujjatManba(guruhlar?: readonly HujjatGuruh[]): TanlovManba {
  const kalit = guruhlar?.length ? [...guruhlar].join(',') : '*';
  let m = hujjatKesh.get(kalit);
  if (!m) {
    const bor = (g: string) => !guruhlar?.length || (guruhlar as readonly string[]).includes(g);
    m = {
      royxat: HUJJAT_TURLARI_KATALOG.filter((t) => bor(t.guruh)).map((t) => ({ kod: t.kod, guruh: t.guruh, ...t.nom, sin: t.eski.join(' ') })),
      guruhlar: GURUHLAR.filter((g) => bor(g.kod)).map((g) => ({ kod: g.kod, ...g.nom })),
      kodHal: hujjatKodi,
      nomOl: (q, til) => hujjatNomi(q, til),
    };
    hujjatKesh.set(kalit, m);
  }
  return m;
}

/** Material toifalari: kod `guruh.kichik`; eski bozor kaliti ham hal bo'ladi (materialKodi). */
export const MATERIAL_MANBA: TanlovManba = {
  royxat: MATERIAL_DARAXT.flatMap((g) => g.kichik.map((k) => ({ kod: `${g.kod}.${k.kod}`, guruh: g.kod, ...k.nom }))),
  guruhlar: MATERIAL_DARAXT.map((g) => ({ kod: g.kod, ...g.nom })),
  kodHal: materialKodi,
  nomOl: (q, til) => materialNomi(q, til),
};

/** Kasb/lavozim. Saqlangan qiymat kod YOKI o'zbekcha nom YOKI eski erkin matn (kasbMatndan hal qiladi). */
export const KASB_MANBA: TanlovManba = {
  royxat: KASBLAR, guruhlar: guruhOl(KASB_GURUHLAR),
  kodHal: (q) => kasbMatndan(q)?.kod ?? null,
};

/** Texnika/mashina turi. Eski ERP nomlari (Ekskavator, Kran ...) ham hal bo'ladi. */
export const TEXNIKA_MANBA: TanlovManba = {
  royxat: TEXNIKALAR, guruhlar: guruhOl(TEXNIKA_GURUHLAR),
  kodHal: (q) => texnikaTopish(q)?.kod ?? (q ? ERP_ESKI_NOM[q] ?? null : null),
};

/** O'lchov birligi (erkin tanlanadigan joylar uchun; smeta normativ birliklari ("100М3") bu manbaga TEGMAYDI). */
export const BIRLIK_MANBA: TanlovManba = {
  royxat: BIRLIKLAR.map((b) => ({ kod: b.kod, guruh: b.oila, uz: b.uz, ru: b.ru, en: b.en, sin: b.sin, belgi: b.belgi })),
  guruhlar: guruhOl(BIRLIK_OILALAR),
  kodHal: (q) => birlikTopish(q)?.kod ?? (q ? AMALIY_KOD[q] ?? null : null),
  odatiy: ESKI_BIRLIK_KODLARI,
};

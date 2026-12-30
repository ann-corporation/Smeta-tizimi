/**
 * «Mening transportim»: sof mantiq (tarmoq yo'q). Server javobi chegarada tekshiriladi; NULL = noma'lum (0 emas).
 * Bugungi holat faqat mavjud ma'lumotdan: birja reyslari (haydovchi akkaunti), o'z qoralama buyurtmalari (kartochka) va «dam» belgisi.
 */
export type OzHaydovchi = { karta: number; foydalanuvchiId: number | null; ism: string; telefon: string | null; faol: boolean };
export type OzMashina = { id: number; raqam: string; turi: string; yukT: number | null; faol: boolean };
export type OzYuk = { id: number; nom: string; aNom: string | null; bNom: string | null; tonna: number | null; sanaDan: string | null; sanaGacha: string | null; mijozIsm: string | null; mijozTelefon: string | null; mashinaId: number | null; karta: number | null };
export type OzPark = { tashuvchiId: number; haydovchilar: OzHaydovchi[]; mashinalar: OzMashina[]; yuklar: OzYuk[] };
export type HaydovchiQayd = { karta: number; mashinaId: number | null; dam: boolean; guvohnomaRaqam: string | null; guvohnomaMuddat: string | null; reyting: number | null; reytingSoni: number };
export type HujjatTuri = 'sugurta' | 'texkoruv' | 'ruxsatnoma';
export const HUJJAT_TURLARI: readonly { kod: HujjatTuri; nom: string }[] = [{ kod: 'sugurta', nom: 'Sug‘urta' }, { kod: 'texkoruv', nom: 'Texnik ko‘rik' }, { kod: 'ruxsatnoma', nom: 'Ruxsatnoma' }];
export type MashinaHujjat = { mashinaId: number; turi: HujjatTuri; muddat: string };
export type ParkQayd = { haydovchilar: HaydovchiQayd[]; hujjatlar: MashinaHujjat[] };
export type ReysQayd = { yuklanganT: number | null; yuklanganM3: number | null; tushirishgaKeldi: string | null };

type So = Record<string, unknown>;
const soMi = (v: unknown): v is So => !!v && typeof v === 'object' && !Array.isArray(v);
const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' || !Number.isFinite(Number(v)) ? null : Number(v));
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const sana = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
const xato = (): never => { throw new Error('JAVOB_NOTOGRI'); };
const royxat = (x: unknown, maydon: string): So[] => (soMi(x) && Array.isArray(x[maydon]) ? (x[maydon] as unknown[]).filter(soMi) : xato());

export function ozParkTekshir(x: unknown): OzPark {
  const tashuvchiId = son(soMi(x) ? x.tashuvchi_id : null) ?? xato();
  return {
    tashuvchiId,
    haydovchilar: royxat(x, 'haydovchilar').flatMap((h) => {
      const karta = son(h.haydovchi_karta_id);
      return karta == null ? [] : [{ karta, foydalanuvchiId: son(h.foydalanuvchi_id), ism: matn(h.ism) ?? '—', telefon: matn(h.telefon), faol: h.holat === 'faol' }];
    }),
    mashinalar: royxat(x, 'mashinalar').flatMap((m) => {
      const id = son(m.id);
      return id == null ? [] : [{ id, raqam: matn(m.davlat_raqami) ?? '—', turi: matn(m.turi) ?? 'boshqa', yukT: son(m.yuk_t), faol: m.holat === 'faol' }];
    }),
    yuklar: royxat(x, 'yuklar').flatMap((y) => {
      const id = son(y.id);
      return id == null ? [] : [{ id, nom: matn(y.nom) ?? '—', aNom: matn(y.a_nom), bNom: matn(y.b_nom), tonna: son(y.tonna), sanaDan: sana(y.sana_dan), sanaGacha: sana(y.sana_gacha),
        mijozIsm: matn(y.mijoz_ism), mijozTelefon: matn(y.mijoz_telefon), mashinaId: son(y.mashina_id), karta: son(y.haydovchi_karta_id) }];
    }),
  };
}

export function parkQaydTekshir(x: unknown): ParkQayd {
  return {
    haydovchilar: royxat(x, 'haydovchilar').flatMap((h) => {
      const karta = son(h.haydovchi_karta_id);
      return karta == null ? [] : [{ karta, mashinaId: son(h.mashina_id), dam: h.dam === true, guvohnomaRaqam: matn(h.guvohnoma_raqam), guvohnomaMuddat: sana(h.guvohnoma_muddat), reyting: son(h.reyting), reytingSoni: son(h.reyting_soni) ?? 0 }];
    }),
    hujjatlar: royxat(x, 'hujjatlar').flatMap((d) => {
      const mashinaId = son(d.mashina_id), muddat = sana(d.muddat), turi = HUJJAT_TURLARI.find((t) => t.kod === d.turi)?.kod;
      return mashinaId == null || !muddat || !turi ? [] : [{ mashinaId, turi, muddat }];
    }),
  };
}

export function reysQaydTekshir(x: unknown): ReysQayd {
  if (!soMi(x) || son(x.bron_id) == null) return xato();
  return { yuklanganT: son(x.yuklangan_t), yuklanganM3: son(x.yuklangan_m3), tushirishgaKeldi: matn(x.tushirishga_keldi) };
}

/** Kartali reys: akkauntsiz haydovchi biriktirilgan birja reysi. */
export type KartaReys = { bronId: number; karta: number; ism: string; telefon: string | null };
export const kartaReysTekshir = (x: unknown): KartaReys[] => royxat(x, 'reyslar').flatMap((r) => {
  const bronId = son(r.bron_id), karta = son(r.haydovchi_karta_id);
  return bronId == null || karta == null ? [] : [{ bronId, karta, ism: matn(r.ism) ?? '—', telefon: matn(r.telefon) }];
});
export type KartaHaydovchi = { haydovchi: { karta: number; ism: string; guvohnomaRaqam: string | null; telefon: string | null } | null; /** Haydovchi nomidan belgilangan qadamlar: kim va qachon. */ qadamlar: { qadam: string; kim: string | null; vaqt: string | null }[] };
export function kartaHaydovchiTekshir(x: unknown): KartaHaydovchi {
  if (!soMi(x) || son(x.bron_id) == null) return xato();
  const h = soMi(x.haydovchi) ? x.haydovchi : null, karta = h ? son(h.haydovchi_karta_id) : null;
  return {
    haydovchi: h && karta != null ? { karta, ism: matn(h.ism) ?? '—', guvohnomaRaqam: matn(h.guvohnoma_raqam), telefon: matn(h.telefon) } : null,
    qadamlar: royxat(x, 'qadamlar').flatMap((q) => { const qadam = matn(q.qadam); return qadam ? [{ qadam, kim: matn(q.kim), vaqt: matn(q.vaqt) }] : []; }),
  };
}
/** Reys ro'yxatiga kartochkali haydovchini qo'shish: server ro'yxati uni bilmaydi. Haydovchi nomidan yuritiladigan reys dispetcherning «o'z» reysi emas (joyi yuborilmasin). */
export function kartaBilan<B extends { id: number; haydovchi_id: number | null; haydovchi: string | null; mening: boolean }>(reyslar: readonly B[], kartali: readonly KartaReys[]): (B & { haydovchi_karta_id?: number | null })[] {
  return reyslar.map((b) => {
    const k = b.haydovchi_id == null ? kartali.find((x) => x.bronId === b.id) : undefined;
    return k ? { ...b, haydovchi: k.ism, haydovchi_karta_id: k.karta, mening: false } : b;
  });
}

/** Firma haydovchilari — YAGONA ta'rif (uy kartasi, park, tayinlash): kartochkalar va login bilan qo'shilganlar birga, bir odam bir marta. */
export type FirmaHaydovchi = { kalit: string; ism: string; foydalanuvchiId: number | null; karta: number | null };
export function firmaHaydovchilari(loginli: readonly { foydalanuvchi_id: number; ism: string; holat: string }[], oz: OzPark | null): FirmaHaydovchi[] {
  const kartalar = (oz?.haydovchilar ?? []).filter((h) => h.faol).map((h): FirmaHaydovchi => ({ kalit: `k${h.karta}`, ism: h.ism, foydalanuvchiId: h.foydalanuvchiId, karta: h.karta }));
  /* O'chirilgan kartochka login ro'yxatida ham «nofaol» keladi — holati bo'yicha tushadi. */
  const bor = new Set((oz?.haydovchilar ?? []).flatMap((h) => (h.foydalanuvchiId == null ? [] : [h.foydalanuvchiId])));
  return [...kartalar, ...loginli.filter((h) => h.holat === 'faol' && !bor.has(h.foydalanuvchi_id)).map((h) => ({ kalit: `u${h.foydalanuvchi_id}`, ism: h.ism, foydalanuvchiId: h.foydalanuvchi_id, karta: null }))];
}

/** Hujjat muddati signali: o'tgan / 30 kun ichida / yaroqli. Sana yo'q — noma'lum (null). */
export type MuddatSignal = 'otgan' | 'yaqin' | 'ok';
export function muddatSignali(muddat: string | null, bugun: string): MuddatSignal | null {
  if (!muddat) return null;
  const k = Math.round((Date.parse(muddat + 'T00:00:00Z') - Date.parse(bugun + 'T00:00:00Z')) / 86_400_000);
  if (!Number.isFinite(k)) return null;
  return k < 0 ? 'otgan' : k <= 30 ? 'yaqin' : 'ok';
}

/** Saqlashdan OLDIN to‘xtatiladigan xato (matn kaliti) yoki null. Noma’lum qiymat (sig‘im, muddat) to‘siq emas. */
export function tayinlashTosiqi({ tonna, mashina, hujjatlar, guvohnomaMuddat, bugun }: { tonna: number | null | undefined; mashina: OzMashina | null | undefined; hujjatlar: readonly MashinaHujjat[]; guvohnomaMuddat: string | null | undefined; bugun: string }): string | null {
  if (muddatSignali(guvohnomaMuddat ?? null, bugun) === 'otgan') return 'Haydovchilik guvohnomasi muddati o‘tgan';
  if (!mashina) return null;
  if (hujjatlar.some((d) => d.mashinaId === mashina.id && muddatSignali(d.muddat, bugun) === 'otgan')) return 'Mashina hujjati muddati o‘tgan';
  return tonna != null && mashina.yukT != null && mashina.yukT < tonna ? 'Mashina sig‘imi yukka yetmaydi' : null;
}

/** Tavsiya tartibi: sig‘adigan eng kichik mashina birinchi, sig‘imi noma’lum keyin, mashinasiz oxirida. */
export function sigimTartib(yukT: number | null | undefined, mashinaBor: boolean): number {
  return !mashinaBor ? 2e9 : yukT ?? 1e9;
}

const kesishadi = (a: OzYuk, b: OzYuk) => !!a.sanaDan && !!b.sanaDan && a.sanaDan <= (b.sanaGacha ?? b.sanaDan) && b.sanaDan <= (a.sanaGacha ?? a.sanaDan);
/** Takror reys: shu haydovchi yoki mashina sanasi kesishgan boshqa o‘z buyurtmasida. */
export function takrorReys(yuklar: readonly OzYuk[], y: OzYuk, { karta, mashinaId }: { karta?: number | null; mashinaId?: number | null }): OzYuk | null {
  return yuklar.find((x) => x.id !== y.id && kesishadi(x, y) && ((karta != null && x.karta === karta) || (mashinaId != null && x.mashinaId === mashinaId))) ?? null;
}

/** Ortilgan og‘irlik (t) tekshiruvi: 100 t dan katta — kg yozilgan; mashina sig‘imidan katta — ortiqcha yuk. */
export function ogirlikXatosi(t: number | null | undefined, sigimT: number | null | undefined): 'birlik' | 'sigim' | null {
  if (t == null) return null;
  return t > 100 ? 'birlik' : sigimT != null && t > sigimT ? 'sigim' : null;
}

export type KunHolati ='bosh' | 'reysda' | 'dam';
/** Haydovchining bugungi holati. Reysda > dam: reys ochiq bo'lsa dam belgisi uni yashirmaydi. */
export function haydovchiHolati(h: OzHaydovchi, { bandIds, bandKartalar, yuklar, dam, bugun }: { bandIds: ReadonlySet<number>; /** Birja reysidagi kartochkalar. */ bandKartalar?: ReadonlySet<number>; yuklar: readonly OzYuk[]; dam: boolean; bugun: string }): KunHolati {
  if (h.foydalanuvchiId != null && bandIds.has(h.foydalanuvchiId)) return 'reysda';
  if (bandKartalar?.has(h.karta)) return 'reysda';
  if (yuklar.some((y) => y.karta === h.karta && y.sanaDan != null && y.sanaDan <= bugun && bugun <= (y.sanaGacha ?? y.sanaDan))) return 'reysda';
  return dam ? 'dam' : 'bosh';
}

export type Kechikish = 'yuklash' | 'yetkazish';
/** Reja sanasidan o'tgan reys. Sana yo'q — kechikish aytilmaydi. */
export function kechikish({ qadam, sanaDan, sanaGacha, bugun }: { qadam: string; sanaDan: string | null | undefined; sanaGacha: string | null | undefined; bugun: string }): Kechikish | null {
  if (qadam === 'yetkazdi') return null;
  const dan = sana(sanaDan), gacha = sana(sanaGacha) ?? dan;
  if (gacha && gacha < bugun) return 'yetkazish';
  return dan && dan < bugun && (qadam === 'bron' || qadam === 'keldi') ? 'yuklash' : null;
}
export const KECHIKISH_MATN: Readonly<Record<Kechikish, string>> = { yuklash: 'Yuklash kechikmoqda', yetkazish: 'Yetkazish muddati o‘tgan' };
/** Ekran amallari: saqlangach qayta o'qish va server yozuvi natijasi. */
export type QaytaOqish = () => PromiseLike<void>;
export type YozuvAmali = () => PromiseLike<{ ok: true } | { ok: false; code: string }>;

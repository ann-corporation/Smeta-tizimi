/**
 * quruvchi/maydon.ts — Qurilish maydoni YOZUVLARI modellari (migratsiya 20270212014100): brigada tarkibi va obyekt tabeli (P1),
 * to'xtalish (P6), master talabnomasi va naryad imzosi (P8). Sof funksiyalar: tarmoq yo'q, pul yo'q.
 * Noma'lum — null (0 emas): soat yozilmagan odam «kiritilmagan», 0 soat — «kelmadi» (sababi bilan).
 */
import { kunQosh, r3 } from './umumiy';

export const KELMASLIK_SABABLARI = ['kasal', 'tatil', 'otgul', 'sababsiz', 'boshqa_obyekt', 'ob_havo', 'boshqa'] as const;
export type KelmaslikSabab = typeof KELMASLIK_SABABLARI[number];
export const KELMASLIK_NOMI: Record<KelmaslikSabab, string> = {
  kasal: 'Kasal', tatil: 'Ta’til', otgul: 'Otgul', sababsiz: 'Sababsiz', boshqa_obyekt: 'Boshqa obyektda', ob_havo: 'Ob-havo', boshqa: 'Boshqa',
};

export const PROSTOY_SABABLARI = ['ob_havo', 'material_yoq', 'front_yoq', 'texnika', 'buyurtmachi', 'boshqa'] as const;
export type ProstoySabab = typeof PROSTOY_SABABLARI[number];
export const PROSTOY_SABAB_NOMI: Record<ProstoySabab, string> = {
  ob_havo: 'Ob-havo', material_yoq: 'Material yo‘q', front_yoq: 'Ish fronti yo‘q', texnika: 'Texnika', buyurtmachi: 'Buyurtmachi', boshqa: 'Boshqa',
};
export const JAVOBGARLAR = ['pudratchi', 'buyurtmachi', 'yetkazuvchi', 'subpudratchi', 'tabiat', 'nomalum'] as const;
export type Javobgar = typeof JAVOBGARLAR[number];
export const JAVOBGAR_NOMI: Record<Javobgar, string> = {
  pudratchi: 'Pudratchi (biz)', buyurtmachi: 'Buyurtmachi', yetkazuvchi: 'Yetkazuvchi', subpudratchi: 'Subpudratchi', tabiat: 'Tabiat (fors-major)', nomalum: 'Aniqlanmagan',
};
/** Sababdan sukut javobgar — serverdagi _t2_maydon_javobgar bilan bir xil (foydalanuvchi «O'zgartirish» bilan almashtiradi). */
export function sukutJavobgar(s: ProstoySabab): Javobgar {
  return s === 'ob_havo' ? 'tabiat' : s === 'buyurtmachi' || s === 'front_yoq' ? 'buyurtmachi' : s === 'material_yoq' || s === 'texnika' ? 'pudratchi' : 'nomalum';
}

/* ───── Server javobi turlari (t2_maydon_ol_v1) ───── */
export type MAzo = { azo_id: number; kadr_id: number; ism: string; dan: string; gacha: string | null };
export type MBrigada = { id: number; nom: string; holat: 'faol' | 'yopilgan'; versiya: number; brigadir_kadr_id: number | null; brigadir: string | null; azolar: MAzo[] };
export type MKadr = { kadr_id: number; ism: string; rol: string | null; obyektda: boolean };
export type MDavomat = { sana: string; kadr_id: number; ism: string; brigada_id: number | null; soat: number; sabab: KelmaslikSabab | null; izoh: string | null; versiya: number };
export type MProstoy = {
  id: number; sana: string; soat: number; sabab: ProstoySabab; javobgar: Javobgar; qator_id: number | null; ish: string | null;
  brigada_id: number | null; brigada: string | null; odam_soni: number | null; izoh: string | null; holat: 'faol' | 'bekor'; bekor_sabab: string | null;
};
export type MIsh = { qator_id: number; kod: string | null; nom: string; birlik: string | null; resurs_soni: number };
export type MResurs = { qator_id: number; kod: string | null; nom: string; birlik: string | null; hajm: number | null; kat: string | null };
export type MMaterial = {
  id: number; sana: string; ish_qator_id: number; ish: string | null; nomi: string; birlik: string | null; miqdor: number; kerak_sana: string | null;
  zayavka_id: number; holat: string | null; keldi: number | null;
};
export type MImzo = { naryad_id: number; rol: 'master' | 'brigadir'; imzoladi_actor_id: number; imzolandi: string; naryad_holat: string; naryad_versiya: number; izoh: string | null;
  /** true - imzodan keyin naryad hajmi yoki narxi o'zgargan; null - eski yozuv, noma'lum. */ ozgargan?: boolean | null };

/* ───── P1: obyekt tabeli qoralamasi («bir marta kiritish») ───── */
export type TabelManba = 'yozuv' | 'oldingi' | null;
export type TabelQator = {
  kadr_id: number; ism: string; soat: number | null; sabab: KelmaslikSabab | null;
  /** 'yozuv' — shu kun allaqachon yozilgan; 'oldingi' — oxirgi yozilgan kundan taklif (sanasi bilan); null — noma'lum. */
  manba: TabelManba; manbaSana: string | null;
};

/** Shu kun uchun ro'yxat: brigada a'zolari (brigada berilmasa — obyektdagi kadrlar). Ma'lum qiymat oldindan to'ldiriladi, manbasi bilan. */
export function tabelQoralama(p: { sana: string; azolar: ReadonlyArray<{ kadr_id: number; ism: string }>; davomat: readonly MDavomat[] }): TabelQator[] {
  const bugungi = new Map(p.davomat.filter((d) => d.sana === p.sana).map((d) => [d.kadr_id, d] as const));
  const oldingi = new Map<number, MDavomat>();
  for (const d of p.davomat) {
    if (d.sana >= p.sana || d.soat <= 0) continue;          // faqat oldingi KELGAN kun taklif bo'ladi (kasallik keyingi kunga ko'chmaydi)
    const e = oldingi.get(d.kadr_id);
    if (!e || d.sana > e.sana) oldingi.set(d.kadr_id, d);
  }
  return p.azolar.map((a) => {
    const b = bugungi.get(a.kadr_id);
    if (b) return { kadr_id: a.kadr_id, ism: a.ism, soat: b.soat, sabab: b.sabab, manba: 'yozuv' as const, manbaSana: b.sana };
    const o = oldingi.get(a.kadr_id);
    if (o) return { kadr_id: a.kadr_id, ism: a.ism, soat: o.soat, sabab: null, manba: 'oldingi' as const, manbaSana: o.sana };
    return { kadr_id: a.kadr_id, ism: a.ism, soat: null, sabab: null, manba: null, manbaSana: null };
  }).sort((x, y) => x.ism.localeCompare(y.ism, 'ru') || x.kadr_id - y.kadr_id);
}

export type TabelYuk = { kadr_id: number; soat: number; sabab: KelmaslikSabab | null };
/** Serverga faqat o'zgargan (yoki yangi) qatorlar. 0 soat sababsiz — xato ro'yxatida (yuborilmaydi). Noma'lum (null) — yuborilmaydi. */
export function tabelYuk(qatorlar: readonly TabelQator[], davomat: readonly MDavomat[], sana: string): { yuk: TabelYuk[]; sababKerak: number[] } {
  const bor = new Map(davomat.filter((d) => d.sana === sana).map((d) => [d.kadr_id, d] as const));
  const yuk: TabelYuk[] = [];
  const sababKerak: number[] = [];
  for (const q of qatorlar) {
    if (q.soat == null || !Number.isFinite(q.soat) || q.soat < 0 || q.soat > 24) continue;
    const sabab = q.soat > 0 ? null : q.sabab;
    if (q.soat === 0 && !sabab) { sababKerak.push(q.kadr_id); continue; }
    const e = bor.get(q.kadr_id);
    if (e && Number(e.soat) === q.soat && (e.sabab ?? null) === sabab) continue;
    yuk.push({ kadr_id: q.kadr_id, soat: q.soat, sabab });
  }
  return { yuk, sababKerak };
}

export type BrigadaTabel = { brigadaId: number | null; nom: string | null; keldi: number; soat: number; kelmadi: Partial<Record<KelmaslikSabab, number>>; odamlar: string[] };
/** Kunlik tabel xulosasi brigadalar bo'yicha (brigada server tomonidan SANADAGI a'zolikdan olingan). */
export function tabelXulosa(davomat: readonly MDavomat[], brigadalar: readonly Pick<MBrigada, 'id' | 'nom'>[], sana: string): { brigadalar: BrigadaTabel[]; keldi: number; soat: number } {
  const nom = new Map(brigadalar.map((b) => [b.id, b.nom] as const));
  const m = new Map<number | null, BrigadaTabel>();
  for (const d of davomat) {
    if (d.sana !== sana) continue;
    const k = d.brigada_id ?? null;
    const g = m.get(k) ?? { brigadaId: k, nom: k == null ? null : nom.get(k) ?? null, keldi: 0, soat: 0, kelmadi: {}, odamlar: [] };
    if (d.soat > 0) { g.keldi += 1; g.soat = r3(g.soat + Number(d.soat)); g.odamlar.push(d.ism); }
    else if (d.sabab) g.kelmadi[d.sabab] = (g.kelmadi[d.sabab] ?? 0) + 1;
    m.set(k, g);
  }
  const l = [...m.values()].sort((a, b) => (a.nom == null ? 1 : b.nom == null ? -1 : a.nom.localeCompare(b.nom, 'ru')));
  for (const g of l) g.odamlar.sort((a, b) => a.localeCompare(b, 'ru'));
  return { brigadalar: l, keldi: l.reduce((s, g) => s + g.keldi, 0), soat: r3(l.reduce((s, g) => s + g.soat, 0)) };
}

/** Kadr sanada qaysi brigadada (a'zolik davri ichida). */
export function kadrBrigadasi(brigadalar: readonly MBrigada[], kadrId: number): MBrigada | null {
  return brigadalar.find((b) => b.azolar.some((a) => a.kadr_id === kadrId)) ?? null;
}

/* ───── P6: to'xtalish xulosasi ───── */
export type ProstoyXulosa = {
  soni: number; soat: number;
  /** Odam-soat: soat × odam soni. Birortasida odam soni yozilmagan bo'lsa — toliqEmas (qiymat faqat ma'lumlar bo'yicha). */
  odamSoat: { qiymat: number | null; toliqEmas: boolean };
  sabab: Array<{ sabab: ProstoySabab; soat: number; soni: number }>;
  javobgar: Array<{ javobgar: Javobgar; soat: number }>;
};
export function prostoyXulosa(qatorlar: readonly MProstoy[], dan?: string, gacha?: string): ProstoyXulosa {
  const f = qatorlar.filter((q) => q.holat === 'faol' && (!dan || q.sana >= dan) && (!gacha || q.sana <= gacha));
  const sm = new Map<ProstoySabab, { soat: number; soni: number }>();
  const jm = new Map<Javobgar, number>();
  let os = 0; let maLum = 0;
  for (const q of f) {
    const s = sm.get(q.sabab) ?? { soat: 0, soni: 0 }; s.soat = r3(s.soat + q.soat); s.soni += 1; sm.set(q.sabab, s);
    jm.set(q.javobgar, r3((jm.get(q.javobgar) ?? 0) + q.soat));
    if (q.odam_soni != null) { os = r3(os + q.soat * q.odam_soni); maLum += 1; }
  }
  return {
    soni: f.length, soat: r3(f.reduce((s, q) => s + q.soat, 0)),
    odamSoat: { qiymat: maLum ? os : null, toliqEmas: maLum < f.length },
    sabab: PROSTOY_SABABLARI.filter((k) => sm.has(k)).map((k) => ({ sabab: k, ...sm.get(k)! })),
    javobgar: JAVOBGARLAR.filter((k) => jm.has(k)).map((k) => ({ javobgar: k, soat: jm.get(k)! })),
  };
}

/* ───── P8: talabnoma va imzo ───── */
/** Talabnoma miqdori taklifi: smetadagi resurs hajmi (ishning to'liq hajmi uchun). Noma'lum — null (foydalanuvchi o'zi yozadi). */
export const talabTaklif = (r: Pick<MResurs, 'hajm'>): number | null => (r.hajm != null && Number.isFinite(r.hajm) && r.hajm > 0 ? r3(r.hajm) : null);

export type ImzoHolat = { master: MImzo | null; brigadir: MImzo | null; toliq: boolean };
export function naryadImzolari(imzolar: readonly MImzo[], naryadId: number): ImzoHolat {
  const master = imzolar.find((i) => i.naryad_id === naryadId && i.rol === 'master') ?? null;
  const brigadir = imzolar.find((i) => i.naryad_id === naryadId && i.rol === 'brigadir') ?? null;
  return { master, brigadir, toliq: !!master && !!brigadir && !master.ozgargan && !brigadir.ozgargan };
}
/** Imzolash mumkin bo'lgan naryad holatlari (server ham shuni tekshiradi). */
export const IMZOLANADIGAN_HOLATLAR = ['bajarildi', 'qabul', 'hisoblandi'] as const;

/** Haftalik/ish jurnali uchun: oxirgi N kun oralig'i. */
export const oxirgiKunlar = (bugun: string, n: number): { dan: string; gacha: string } => ({ dan: kunQosh(bugun, -(n - 1)), gacha: bugun });

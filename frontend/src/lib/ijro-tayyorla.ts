/**
 * IJRO HUJJATLARINI TAYYORLASH VA TARTIBLASH — sof mantiq (tarmoq/UI yo'q).
 *  1) «Nima yetishmayapti»: АОSR siz yashirin ishlar smeta razdeli bo'yicha guruhlanadi;
 *  2) guruhdan АОSR qoralamasi (mavjud `qoralamaTanlangandan` + fakt sanalari + imzochilar) — holat DOIM 'yangi';
 *  3) reestr tartibi: razdel tartibi → ish sanasi → akt raqami; raqam bo'shliqlari/takrorlari.
 * Yangi biznes qoida yo'q: coverage/fakt/imzochi ma'lumoti o'qiladi; noma'lum — bo'sh (o'ylab topilmaydi).
 */
import type { AosrCoverage } from '../api/t2-aosr';
import { resursKatmi } from './aosr-resurs';
import type { AosrKomissiyaYozuv, AosrMalumot, AosrV2 } from '../api/t2-ijro';
import type { ObyektImzochi } from '../api/obyekt-imzochi';
import { aosrKomissiyaTartibi } from './aosr-export';
import { qoralamaTanlangandan } from './aosr-qoralama';
import { materiallarMatni } from './aosr-sertifikat';
import type { NazoratYozuv } from './quruvchi/sifat';

import { RAZDELSIZ, razdelXaritasi, type QatorMeta, type RazdelInfo } from './razdel-xaritasi';
export { RAZDELSIZ };
export type { QatorMeta, RazdelInfo };

const resursmi = (c: { kat?: string | null }) => resursKatmi(c.kat);

/** Razdel yo'llarini solishtirish: yo'l — tartib raqamlari zanjiri (ildizdan). */
export function yolSolishtir(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? -1; const y = b[i] ?? -1;
    if (x !== y) return x - y;
  }
  return 0;
}

export { razdelXaritasi };

/* ── 1. «Nima yetishmayapti» ─────────────────────────────────────── */
export type YetishmaydiGuruh = {
  razdelId: number | null; nom: string; yol: readonly number[];
  /** АОСР siz yashirin ishlar. */
  ishlar: AosrCoverage[];
  /** Ishlarga tegishli resurslar (material/uskuna, fakt>0) — qoralamada 3-bo'limga tushadi. */
  resurslar: { ishId: number; c: AosrCoverage }[];
  /** Smeta tartibidagi keyingi ish (qoralamaning «keyingi ishlar» maydoni); noma'lum — null. */
  keyingiIshlar?: string | null;
};

export function yetishmayotganlar(coverage: readonly AosrCoverage[], meta: readonly QatorMeta[]): YetishmaydiGuruh[] {
  const rz = razdelXaritasi(meta);
  /* Material/uskuna qatori yashirin ish emas — sahifadagi «Aktsiz yashirin ish» soni bilan bir xil (35 va 36 farqi). */
  const kerak = coverage.filter((c) => c.yashirin && !c.akt_bor && !resursmi(c));
  const ids = new Set(kerak.map((c) => c.qator_id));
  const ota = new Map(meta.map((m) => [m.id, m.ota_id] as const));
  const guruhlar = new Map<number | null, YetishmaydiGuruh>();
  const guruh = (id: number) => {
    const r = rz.get(id) ?? RAZDELSIZ;
    let g = guruhlar.get(r.id);
    if (!g) { g = { razdelId: r.id, nom: r.nom, yol: r.yol, ishlar: [], resurslar: [] }; guruhlar.set(r.id, g); }
    return g;
  };
  for (const c of kerak) guruh(c.qator_id).ishlar.push(c);
  for (const c of coverage) {
    if (!resursmi(c) || ids.has(c.qator_id)) continue;
    const o = ota.get(c.qator_id);
    if (o != null && ids.has(o)) guruh(o).resurslar.push({ ishId: o, c });
  }
  for (const g of guruhlar.values()) g.keyingiIshlar = keyingiIshNomi(g.ishlar, coverage, meta);
  return [...guruhlar.values()].sort((a, b) => yolSolishtir(a.yol, b.yol));
}

/* ── 2. Qoralama ─────────────────────────────────────────────────── */
export type FaktAktSana = { id: number; sana: string | null };
export type FaktAktQatorLink = { akt_id: number; qator_id: number };

/** Berilgan qatorlar bo'yicha fakt hujjatlarining eng erta / eng kech sanasi (bo'sh — null). */
export function sanaOraligi(qatorIds: readonly number[], links: readonly FaktAktQatorLink[], aktlar: readonly FaktAktSana[]): { boshlanish: string | null; tugash: string | null } {
  const set = new Set(qatorIds);
  const sana = new Map(aktlar.map((a) => [a.id, a.sana ? a.sana.slice(0, 10) : null] as const));
  const sanalar = links.filter((l) => set.has(l.qator_id)).map((l) => sana.get(l.akt_id) ?? null).filter((s): s is string => !!s).sort();
  return { boshlanish: sanalar[0] ?? null, tugash: sanalar[sanalar.length - 1] ?? null };
}

const IMZO_ROL: Record<string, 'smo' | 'subpudratchi' | 'bosh_pudratchi' | 'texnadzor' | 'loyihachi'> = {
  texnadzor: 'texnadzor', loyihachi: 'loyihachi', subpudratchi: 'subpudratchi', pudratchi: 'smo',
};

/** `t2_obyekt_imzochi` (meros bilan hisoblangan effektiv yozuvlar) → АОСР komissiyasi. Nom o'ylab topilmaydi. */
export function komissiyaImzochilardan(imzochilar: readonly ObyektImzochi[] | null | undefined): { komissiya: AosrKomissiyaYozuv[]; blank: 'subpudratchili' | 'subpudratchisiz' } {
  const bor = (rol: string) => imzochilar?.find((x) => x.rol === rol)?.effektiv ?? null;
  const blank = bor('subpudratchi') ? 'subpudratchili' : 'subpudratchisiz';
  const azolar: AosrKomissiyaYozuv[] = [];
  for (const x of imzochilar ?? []) {
    const e = x.effektiv; const rol = IMZO_ROL[x.rol];
    if (!e || !rol || (rol === 'subpudratchi' && blank !== 'subpudratchili')) continue;
    azolar.push({
      rol: rol === 'smo' && blank === 'subpudratchili' ? 'bosh_pudratchi' : rol,
      ...(e.tashkilot ? { tashkilot: e.tashkilot } : {}), ...(e.fio ? { fio: e.fio } : {}), ...(e.lavozim ? { lavozim: e.lavozim } : {}),
    });
  }
  return {
    komissiya: aosrKomissiyaTartibi(blank, azolar).map((k) => ({
      rol: String(k.rol), ...(k.tashkilot ? { tashkilot: k.tashkilot } : {}), ...(k.fio ? { fio: k.fio } : {}), ...(k.lavozim ? { lavozim: k.lavozim } : {}),
    })),
    blank,
  };
}

export type QoralamaOpsiya = {
  raqam: string;
  sanalar?: { boshlanish: string | null; tugash: string | null };
  /** Bugun (Asia/Tashkent, `bugunToshkent()`): fakt sanasi yo'q bo'lsa akt sanasi shu; fakt sanalari bundan keyin bo'lmaydi (sana qorovuli). */
  bugun?: string;
  /** Smeta/zanjir tartibidagi keyingi ish nomi (`keyingiIshNomi`); noma'lum bo'lsa bo'sh. */
  keyingiIshlar?: string | null;
  /** Imzochilar (razdel → obyekt → loyiha merosi bilan: `obyektImzochilarOl(.., razdelId)`). */
  imzochilar?: readonly ObyektImzochi[] | null;
  /** Reestrda bo'lmagan rol uchun ZAXIRA — oxirgi aktning sukut qiymatlari. */
  sukut?: { komissiya?: AosrKomissiyaYozuv[]; blank?: 'subpudratchili' | 'subpudratchisiz'; loyihaTashkiloti?: string | null };
  /** Kirish nazorati yozuvlari: materialning sertifikat/pasport raqami shu yerdan yoziladi. O'qilmasa — raqamsiz. */
  nazorat?: readonly NazoratYozuv[] | null;
  /** Material qatori → turgan ishi (tanlovga qo'lda qo'shilgan materiallar uchun); razdel resurslarida ish ma'lum. */
  otaOf?: ReadonlyMap<number, number | null>;
};

const bosh = (s: string | null | undefined) => (s ?? '').trim();
const azoToldimi = (k: AosrKomissiyaYozuv) => !!(bosh(k.fio) || bosh(k.tashkilot) || bosh(k.lavozim));

/**
 * Komissiya: imzochilar reestri (razdel → obyekt → loyiha) birinchi; reestrda yo'q ROL uchun oxirgi aktdagi shu rol (zaxira).
 * Reestr umuman bo'sh bo'lsa — oxirgi akt komissiyasi o'zgarishsiz; u ham yo'q bo'lsa — bo'sh rollar.
 */
/** Oldingi aktdan sukut: loyihachi/texnadzor o'rniga pudratchi odamining ismi tushgan bo'lsa olinmaydi (bo'sh qoladi, so'raladi). */
function sukutRolMos(oxirgi: readonly AosrKomissiyaYozuv[], reestr: readonly AosrKomissiyaYozuv[] = []): AosrKomissiyaYozuv[] {
  const pudratchi = new Set([...oxirgi, ...reestr].filter((k) => k.rol === 'smo' || k.rol === 'subpudratchi' || k.rol === 'bosh_pudratchi').map((k) => bosh(k.fio).toLowerCase()).filter(Boolean));
  return oxirgi.map((k) => ((k.rol === 'loyihachi' || k.rol === 'texnadzor') && pudratchi.has(bosh(k.fio).toLowerCase()) ? { rol: k.rol } : { ...k }));
}

export function komissiyaToldir(imzochilar: readonly ObyektImzochi[] | null | undefined, sukut?: QoralamaOpsiya['sukut']): { komissiya: AosrKomissiyaYozuv[]; blank: 'subpudratchili' | 'subpudratchisiz' } {
  const imzo = imzochilar?.some((x) => x.effektiv) ? komissiyaImzochilardan(imzochilar) : null;
  const blank = imzo?.blank ?? sukut?.blank ?? 'subpudratchisiz';
  if (!imzo) return { blank, komissiya: sukut?.komissiya?.length ? sukutRolMos(sukut.komissiya) : aosrKomissiyaTartibi(blank, []).map((k) => ({ rol: String(k.rol) })) };
  const oxirgi = sukutRolMos(sukut?.komissiya ?? [], imzo.komissiya);
  const komissiya = aosrKomissiyaTartibi(blank, []).map((k) => {
    const rol = String(k.rol);
    return imzo.komissiya.find((x) => x.rol === rol && azoToldimi(x)) ?? (oxirgi.find((x) => x.rol === rol && azoToldimi(x)) ? { ...oxirgi.find((x) => x.rol === rol && azoToldimi(x))! } : { rol });
  });
  return { komissiya, blank };
}

const chek = (iso: string | null | undefined, bugun?: string) => (iso && bugun && iso > bugun ? bugun : iso ?? undefined);

/** Smeta tartibidagi keyingi ish: tanlangan ishlardan eng keyingisining (tartib) ota qatori ostidagi navbatdagi ish nomi; yo'q bo'lsa null. */
export function keyingiIshNomi(tanlangan: readonly AosrCoverage[], coverage: readonly AosrCoverage[], meta: readonly QatorMeta[]): string | null {
  const m = new Map(meta.map((x) => [x.id, x] as const));
  const ids = new Set(tanlangan.map((c) => c.qator_id));
  const tr = (id: number) => m.get(id)?.tartib ?? id;
  const ishlar = tanlangan.filter((c) => !resursmi(c) && m.has(c.qator_id)).sort((a, b) => tr(b.qator_id) - tr(a.qator_id));
  const oxirgi = ishlar[0]; if (!oxirgi) return null;
  const ota = m.get(oxirgi.qator_id)?.ota_id ?? null;
  const keyingi = coverage.filter((c) => !resursmi(c) && !ids.has(c.qator_id) && m.has(c.qator_id) && (m.get(c.qator_id)?.ota_id ?? null) === ota && tr(c.qator_id) > tr(oxirgi.qator_id) && bosh(c.nom))
    .sort((a, b) => tr(a.qator_id) - tr(b.qator_id))[0];
  return keyingi ? bosh(keyingi.nom).slice(0, 300) : null;
}

/** Qoralamada hali noma'lum maydonlar (UI «N ta maydon yetishmaydi»): komissiya a'zosining F.I.Sh., loyiha tashkiloti, ish sanalari, keyingi ish, materiallar. */
export function qoralamaYetishmaydi(m: Pick<AosrMalumot, 'komissiya' | 'loyiha_tashkiloti' | 'boshlanish_sana' | 'tugash_sana' | 'keyingi_ishlar' | 'materiallar'>): string[] {
  const out: string[] = [];
  for (const k of m.komissiya ?? []) if (!bosh(k.fio)) out.push(`komissiya.${k.rol}`);
  if (!bosh(m.loyiha_tashkiloti)) out.push('loyiha_tashkiloti');
  if (!m.boshlanish_sana || !m.tugash_sana) out.push('sanalar');
  if (!bosh(m.keyingi_ishlar)) out.push('keyingi_ishlar');
  if (!bosh(m.materiallar)) out.push('materiallar');
  return out;
}

/**
 * Tanlangan yashirin ishlar (bitta razdel) → bitta АОSR qoralamasi; holat DOIM 'yangi' (tasdiqlanmaydi).
 * Hamma maydon ma'lumotdan o'zi to'ladi: komissiya (reestr, so'ng oxirgi akt), ish sanalari (fakt min/max), akt sanasi (oxirgi fakt sanasi yoki bugun),
 * loyiha tashkiloti (loyihachi imzochi, so'ng oxirgi akt), keyingi ish, materiallar. Noma'lum — bo'sh (`qoralamaYetishmaydi`).
 */
export function qoralamaGuruhdan(g: Pick<YetishmaydiGuruh, 'nom' | 'resurslar'>, tanlangan: readonly AosrCoverage[], o: QoralamaOpsiya): AosrMalumot {
  const resurslar = g.resurslar.filter((r) => tanlangan.some((t) => t.qator_id === r.ishId)).map((r) => r.c);
  const bazaMalumot = qoralamaTanlangandan([...tanlangan, ...resurslar]);
  const ishOf = (id: number) => g.resurslar.find((r) => r.c.qator_id === id)?.ishId ?? o.otaOf?.get(id) ?? null;
  const ishSoni = tanlangan.filter((c) => !resursmi(c)).length;
  const kom = komissiyaToldir(o.imzochilar, o.sukut);
  const loyihachi = o.imzochilar?.find((x) => x.rol === 'loyihachi')?.effektiv;
  const tugash = chek(o.sanalar?.tugash, o.bugun);
  const boshlanish = chek(o.sanalar?.boshlanish, o.bugun);
  return {
    tur: 'aosr', holat: 'yangi', raqam: o.raqam,
    ...bazaMalumot,
    materiallar: materiallarMatni([...tanlangan.filter(resursmi), ...resurslar], o.nazorat ?? [], ishOf).matn,
    ish_nomi: ishSoni > 1 && g.nom ? g.nom : bazaMalumot.ish_nomi,
    sana: tugash ?? o.bugun, boshlanish_sana: boshlanish, tugash_sana: tugash,
    blank_varianti: kom.blank,
    loyiha_tashkiloti: bosh(loyihachi?.tashkilot) || bosh(o.sukut?.loyihaTashkiloti), chetlanishlar: 'Нет',
    ...(bosh(o.keyingiIshlar) ? { keyingi_ishlar: bosh(o.keyingiIshlar) } : {}),
    komissiya: kom.komissiya,
  };
}

/* ── 3. Reestr tartibi ───────────────────────────────────────────── */
const raqamSoni = (r: string | null | undefined): number | null => {
  const m = /\d+/.exec(String(r ?? '')); return m ? Number(m[0]) : null;
};

export type AosrTartibMeta = { razdel: RazdelInfo; ishSana: string | null };

/** АОSR → razdel (bog'langan qatorlarning eng birinchisi) va ish sanasi. */
export function aosrTartibMeta(a: Pick<AosrV2, 'id' | 'sana' | 'boshlanish_sana'>, qatorIds: readonly number[], rz: ReadonlyMap<number, RazdelInfo>): AosrTartibMeta {
  const r = qatorIds.map((q) => rz.get(q)).filter((x): x is RazdelInfo => !!x && x.id != null).sort((x, y) => yolSolishtir(x.yol, y.yol))[0] ?? RAZDELSIZ;
  return { razdel: r, ishSana: a.boshlanish_sana ?? a.sana ?? null };
}

/** Tartib: razdel tartibi → ish sanasi → raqam → id. Razdelsiz/sanasiz — oxirida. */
export function aosrTartibla<T extends Pick<AosrV2, 'id' | 'raqam'>>(aktlar: readonly T[], meta: ReadonlyMap<number, AosrTartibMeta>): T[] {
  return aktlar.slice().sort((a, b) => {
    const x = meta.get(a.id); const y = meta.get(b.id);
    return yolSolishtir(x?.razdel.yol ?? RAZDELSIZ.yol, y?.razdel.yol ?? RAZDELSIZ.yol)
      || (x?.ishSana ?? '9999').localeCompare(y?.ishSana ?? '9999')
      || (raqamSoni(a.raqam) ?? Infinity) - (raqamSoni(b.raqam) ?? Infinity)
      || a.id - b.id;
  });
}

/**
 * Akt raqamlaridagi bo'shliqlar (1..max orasida yo'q) va takrorlar — faqat raqamli raqamlar.
 * `bekor` — bekor qilingan aktlar: ularning raqami band, bo'shliq emas.
 */
export function raqamTekshiruv(aktlar: readonly Pick<AosrV2, 'raqam'>[], bekor: readonly Pick<AosrV2, 'raqam'>[] = []): { yoq: number[]; takror: number[] } {
  const soni = aktlar.map((a) => raqamSoni(a.raqam)).filter((n): n is number => n != null && n > 0);
  const bor = new Set<number>(); const takror = new Set<number>();
  for (const n of soni) { if (bor.has(n)) takror.add(n); bor.add(n); }
  const max = soni.length ? Math.max(...soni) : 0;
  const yoq: number[] = [];
  const bekorSon = new Set(bekor.map((a) => raqamSoni(a.raqam)));
  for (let i = 1; i <= max; i++) if (!bor.has(i) && !bekorSon.has(i)) yoq.push(i);
  return { yoq, takror: [...takror].sort((a, b) => a - b) };
}

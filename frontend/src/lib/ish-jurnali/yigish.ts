/**
 * ish-jurnali/yigish.ts — «Общий журнal работ» va kunlik hisobot uchun sof o'qish modeli (tarmoq yo'q, narx yo'q).
 * Har manba davr uchun BIR MARTA o'qiladi (api/t2-ish-jurnali.ts); bu yerda faqat sanaga ajratiladi.
 * Noma'lum — bo'sh: o'qib bo'lmagan manba `{ ok: false, sabab }` bo'lib qoladi va ekranda «ma'lumot yo'q» deb ko'rinadi (0 emas).
 */
export type Manba<T> = { ok: true; qatorlar: T[] } | { ok: false; sabab: string };

export type FaktYozuv = { sana: string; qatorId: number; kod: string | null; nom: string; birlik: string | null; hajm: number; /** Fakt hujjati (maxsus jurnal bog'lanishi). */ aktId?: number;
  /** Faqat minus hajmda: smetaning minus qatori (normaga keltirish) yoki avval yozilgan hajmni kamaytirish. */
  tuzatish?: TuzatishTuri; sabab?: string | null };
export type TuzatishTuri = 'smeta_minus' | 'kamaytirish';
export type OdamYozuv = { sana: string; ism: string };
export type NaryadYozuv = { raqam: string; usta: string; brigada: string | null; dan: string | null; gacha: string | null; yaratildi: string | null };
export type TexnikaYozuv = { sana: string; nom: string; raqam: string | null; haydovchi: string | null };
export type MaterialYozuv = { sana: string; nomi: string; birlik: string; hajm: number; yetkazuvchi: string | null; /** Ombor kirimi qatori (t2_sklad_harakat). */ id?: number };
export type AosrYozuv = { sana: string | null; raqam: string | null; nom: string | null; holat: string };
export type LabYozuv = { sana: string | null; raqam: string; tur: string; natija: string; konstruksiya: string | null; id?: number; sinovTuri?: string; marka?: string | null };
export type MurojaatYozuv = { id: number; turi: string; sarlavha: string; holat: string; berildi: string; yopildi: string | null; muddat: string | null };
export type FotoYozuv = { sana: string; soni: number };
/** To'xtalish (Qurilish maydoni, 20270212014100). Bekor qilingani kirmaydi. Pul yo'q. */
export type ProstoyYozuv = { sana: string; soat: number; sabab: string; javobgar: string; ish: string | null; brigada: string | null; odamSoni: number | null; izoh: string | null };

export type ManbaToplam = {
  fakt: Manba<FaktYozuv>; odam: Manba<OdamYozuv>; naryad: Manba<NaryadYozuv>; texnika: Manba<TexnikaYozuv>; material: Manba<MaterialYozuv>;
  aosr: Manba<AosrYozuv>; lab: Manba<LabYozuv>; murojaat: Manba<MurojaatYozuv>; foto: Manba<FotoYozuv>;
  /** Ixtiyoriy: server yangilangan bo'lsa (t2_maydon_ol_v1). Berilmasa jurnal avvalgidek. */
  prostoy?: Manba<ProstoyYozuv>;
};
export type BolimKalit = keyof ManbaToplam;
export const BOLIM_NOMI: Record<BolimKalit, string> = {
  fakt: 'Bajarilgan ishlar', odam: 'Tabel (xodimlar)', naryad: 'Naryad (brigadalar)', texnika: 'Texnika (reyslar)', material: 'Kelgan materiallar',
  aosr: 'Yashirin ishlar dalolatnomalari', lab: 'Laboratoriya natijalari', murojaat: 'Remark va predpisaniyalar', foto: 'Foto-dalil', prostoy: 'To‘xtalishlar',
};

export type KunYozuvi = {
  sana: string;
  /** `tuzatish` faqat kunlik sof hajm minus bo'lsa turadi — u bajarilgan ish emas, tuzatish. */
  ishlar: Array<{ kod: string | null; nom: string; birlik: string | null; hajm: number; tuzatish?: TuzatishTuri; sabab?: string | null }>;
  odamlar: string[]; brigadalar: Array<{ usta: string; brigada: string | null }>;
  texnika: TexnikaYozuv[]; materiallar: MaterialYozuv[]; aosr: AosrYozuv[]; lab: LabYozuv[];
  berilgan: MurojaatYozuv[]; yopilgan: MurojaatYozuv[]; fotoSoni: number | null;
  /** Faqat to'xtalish manbasi berilganda va shu kun to'xtalish bo'lsa. */
  prostoylar?: ProstoyYozuv[];
};
export type Jami = { birlik: string; hajm: number };
export type JurnalModeli = { dan: string; gacha: string; kunlar: KunYozuvi[]; yoq: Array<{ bolim: BolimKalit; sabab: string }>; jami: Jami[]; murojaatlar: MurojaatYozuv[] };

export const MAX_KUN = 62;
/** Ish jurnaliga faqat nazorat remarklari kiradi: hujjat so'rovi, ekspertiza izohi, RFI, sinov/yetkazish talabi — jurnal remarki emas. */
const JURNAL_REMARK: ReadonlySet<string> = new Set(['remark', 'predpisaniya', 'mualliflik_remark']);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isoMi = (s: unknown): s is string => typeof s === 'string' && ISO.test(s) && !Number.isNaN(Date.parse(s));
export const kun10 = (s: string | null | undefined): string | null => (s && ISO.test(s.slice(0, 10)) ? s.slice(0, 10) : null);

export function kunlarRoyxati(dan: string, gacha: string): string[] {
  if (!isoMi(dan) || !isoMi(gacha) || dan > gacha) return [];
  const out: string[] = [];
  for (let d = new Date(`${dan}T00:00:00Z`); out.length < MAX_KUN; d = new Date(d.getTime() + 86_400_000)) {
    const s = d.toISOString().slice(0, 10);
    if (s > gacha) break;
    out.push(s);
  }
  return out;
}
const r3 = (x: number) => Math.round(x * 1000) / 1000;

export function jamiHisobla(kunlar: readonly KunYozuvi[]): Jami[] {
  const m = new Map<string, number>();
  for (const k of kunlar) for (const i of k.ishlar) { const b = (i.birlik ?? '').trim(); m.set(b, (m.get(b) ?? 0) + i.hajm); }
  return [...m.entries()].map(([birlik, hajm]) => ({ birlik, hajm: r3(hajm) })).sort((a, b) => a.birlik.localeCompare(b.birlik, 'ru'));
}

export function jurnalYigish(m: ManbaToplam, dan: string, gacha: string): JurnalModeli {
  const sanalar = kunlarRoyxati(dan, gacha);
  const bor = new Set(sanalar);
  const xarita = new Map<string, KunYozuvi>();
  const kun = (s: string | null): KunYozuvi | null => {
    if (!s || !bor.has(s)) return null;
    let k = xarita.get(s);
    if (!k) { k = { sana: s, ishlar: [], odamlar: [], brigadalar: [], texnika: [], materiallar: [], aosr: [], lab: [], berilgan: [], yopilgan: [], fotoSoni: null }; xarita.set(s, k); }
    return k;
  };
  const yoq: JurnalModeli['yoq'] = [];
  for (const kalit of Object.keys(m) as BolimKalit[]) { const x = m[kalit]; if (x && !x.ok) yoq.push({ bolim: kalit, sabab: x.sabab }); }

  if (m.fakt.ok) {
    // Bir kunda bir ish bir necha hujjatda bo'lsa — qator bo'yicha yig'iladi.
    const ish = new Map<string, KunYozuvi['ishlar'][number]>();
    for (const f of m.fakt.qatorlar) {
      const k = kun(f.sana); if (!k || !Number.isFinite(f.hajm) || f.hajm === 0) continue;
      const kalit = `${f.sana}:${f.qatorId}`;
      let e = ish.get(kalit);
      if (e) e.hajm = r3(e.hajm + f.hajm); else { e = { kod: f.kod, nom: f.nom, birlik: f.birlik, hajm: r3(f.hajm) }; ish.set(kalit, e); k.ishlar.push(e); }
      if (f.tuzatish) { e.tuzatish = f.tuzatish; if (f.sabab) e.sabab = f.sabab; }
    }
    // Sof hajm minus bo'lmasa — tuzatish belgisi kerak emas (kun ichida netlandi).
    for (const e of ish.values()) if (e.hajm >= 0) { delete e.tuzatish; delete e.sabab; }
      else e.tuzatish ??= 'kamaytirish';
  }
  if (m.odam.ok) for (const o of m.odam.qatorlar) { const k = kun(o.sana); if (k && !k.odamlar.includes(o.ism)) k.odamlar.push(o.ism); }
  if (m.texnika.ok) for (const t of m.texnika.qatorlar) kun(t.sana)?.texnika.push(t);
  if (m.material.ok) for (const t of m.material.qatorlar) kun(t.sana)?.materiallar.push(t);
  if (m.aosr.ok) for (const a of m.aosr.qatorlar) kun(kun10(a.sana))?.aosr.push(a);
  if (m.lab.ok) for (const a of m.lab.qatorlar) kun(kun10(a.sana))?.lab.push(a);
  if (m.prostoy?.ok) for (const p of m.prostoy.qatorlar) { const k = kun(p.sana); if (k) (k.prostoylar ??= []).push(p); }
  if (m.foto.ok) for (const f of m.foto.qatorlar) { const k = kun(f.sana); if (k) k.fotoSoni = (k.fotoSoni ?? 0) + f.soni; }
  const murojaatlar: MurojaatYozuv[] = [];
  if (m.murojaat.ok) {
    for (const x of m.murojaat.qatorlar) {
      if (!JURNAL_REMARK.has(x.turi)) continue;
      const b = kun10(x.berildi); const y = kun10(x.yopildi);
      const ichida = (b != null && bor.has(b)) || (y != null && bor.has(y));
      if (ichida) murojaatlar.push(x);
      if (b) kun(b)?.berilgan.push(x);
      if (y) kun(y)?.yopilgan.push(x);
    }
  }
  /* Naryad davri — ish dalili emas: brigada faqat boshqa yozuvi bor kunga qo'shiladi (ishlanmagan kunga «Бригады» yozuvi chiqmasin). */
  if (m.naryad.ok) {
    for (const n of m.naryad.qatorlar) {
      const dn = kun10(n.dan) ?? kun10(n.yaratildi); const gc = kun10(n.gacha) ?? dn;
      if (!dn || !gc) continue;
      for (const s of sanalar) {
        const k = s >= dn && s <= gc ? xarita.get(s) : undefined;
        if (k && !k.brigadalar.some((b) => b.usta === n.usta && b.brigada === n.brigada)) k.brigadalar.push({ usta: n.usta, brigada: n.brigada });
      }
    }
  }
  const kunlar = [...xarita.values()].sort((a, b) => a.sana.localeCompare(b.sana));
  return { dan, gacha, kunlar, yoq, jami: jamiHisobla(kunlar), murojaatlar: murojaatlar.sort((a, b) => a.berildi.localeCompare(b.berildi) || a.id - b.id) };
}

/** Oddiy kun: ma'lumot bor, hamma bo'lim o'qilgan — bitta bosish bilan tasdiqlanadi. */
export const kunBoshmi = (k: KunYozuvi | undefined): boolean => !k || (!k.ishlar.length && !k.odamlar.length && !k.brigadalar.length && !k.texnika.length && !k.materiallar.length && !k.aosr.length && !k.lab.length && !k.berilgan.length && !k.yopilgan.length && !k.prostoylar?.length);

/** Davr to'g'ri va MAX_KUN dan uzun emasmi. */
export const davrYaroqlimi = (dan: string, gacha: string): boolean => isoMi(dan) && isoMi(gacha) && dan <= gacha && kunlarRoyxati(dan, gacha).length === Math.round((Date.parse(gacha) - Date.parse(dan)) / 86_400_000) + 1;


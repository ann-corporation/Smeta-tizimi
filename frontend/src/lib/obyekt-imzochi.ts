/**
 * Obyekt imzochilarini hujjat imzo nomlariga aylantirish — sof mantiq (UI/tarmoqdan mustaqil).
 * Har rol uchun ustunlik: tayinlangan imzochi (server merosi: razdel → obyekt → loyiha; razdel konteksti bo'lmasa obyekt)
 * > shartnoma tomoni (tashkilot nomi) > bo'sh (hujjatda chiziq).
 * `tuzuvchi` / `tekshiruvchi` — hujjatni tayyorlovchining o'z odamlari: kompaniya sukut qiymatidan, obyektga bog'lanmaydi.
 * Nom hech qachon o'ylab topilmaydi; bo'sh qator — «qiymat yo'q», nol emas.
 */
import type { ImzoNomlar } from './hujjat-yozuvchi/imzo';
import type { ImzochiMaydonlar, ImzochiRol, ObyektImzochi } from '../api/obyekt-imzochi';
import type { Liniya } from '../api/t2-shartnoma-liniya';
import { imzoNomlariTomonlardan } from './shartnoma-liniya';

/** Hujjat imzo blokidagi tomonlar (loyihachi imzo blokida yo'q). */
export const IMZO_TOMONLARI = ['zakazchik', 'pudratchi', 'subpudratchi', 'texnadzor'] as const satisfies readonly (keyof ImzoNomlar & ImzochiRol)[];
export type ImzoTomonKalit = (typeof IMZO_TOMONLARI)[number];

/** «tashkilot, lavozim, F.I.O.» — bo'shlari tashlanadi; hammasi bo'sh bo'lsa NULL (chiziq chiqadi). */
export function imzochiMatni(m: ImzochiMaydonlar | null | undefined): string | null {
  const s = [m?.tashkilot, m?.lavozim, m?.fio].map((x) => (x ?? '').trim()).filter(Boolean).join(', ');
  return s || null;
}

/** Obyektning shartnomalaridan (asosiy + qo'shimcha) tomon tashkilotlari nomi. */
export function shartnomaImzoNomlari(l: Liniya | null | undefined, obyektId: number): ImzoNomlar {
  if (!l) return {};
  const ob = l.obyektlar.find((o) => o.id === obyektId);
  const asosiy = l.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
  const qoshimcha = l.shartnomalar.filter((s) => !s.asosiy && s.obyektlar.includes(obyektId));
  return imzoNomlariTomonlardan([...(asosiy?.tomonlar ?? []), ...qoshimcha.flatMap((s) => s.tomonlar)]);
}

/** Bizning kompaniya profilidan: tashkilot (toliq_nom), rahbar F.I.O., lavozim; bosh hisobchi (ixtiyoriy, profilda bo'lmasligi mumkin). */
export type ImzoOzProfil = { tashkilot?: string | null; rahbar?: string | null; lavozim?: string | null; bosh_hisobchi?: string | null };

/** Kompaniya profili (`KompaniyaProfil`, yangi maydonlari bo'lmasligi ham mumkin) → imzo manbai. Hammasi bo'sh bo'lsa NULL. */
export function profildanImzoOz(p: { nom?: string | null; toliq_nom?: string | null; rahbar?: string | null; rahbar_lavozimi?: string | null; bosh_hisobchi?: string | null } | null | undefined): ImzoOzProfil | null {
  if (!p) return null;
  const s = (x: string | null | undefined) => (x ?? '').trim() || null;
  const o: ImzoOzProfil = { tashkilot: s(p.toliq_nom) ?? s(p.nom), rahbar: s(p.rahbar), lavozim: s(p.rahbar_lavozimi), bosh_hisobchi: s(p.bosh_hisobchi) };
  return o.rahbar || o.tashkilot ? o : null;
}

/** Kompaniya sukut qiymati hech qachon saqlanmagan bo'lsa — profildan tuzuvchi (rahbar) / tekshiruvchi (bosh hisobchi). Bo'sh bo'lsa NULL. */
export function profildanImzoSukut(oz: ImzoOzProfil | null | undefined): ImzoNomlar | null {
  const out: ImzoNomlar = {};
  const t = imzochiMatni({ lavozim: oz?.lavozim, fio: oz?.rahbar });
  if (t) out.tuzuvchi = t;
  const b = (oz?.bosh_hisobchi ?? '').trim();
  if (b) out.tekshiruvchi = b;
  return Object.keys(out).length ? out : null;
}

export type ImzoManbalari = {
  imzochilar?: readonly ObyektImzochi[] | null;
  /** Shartnoma tomonlaridan olingan tashkilot nomlari. */
  shartnoma?: ImzoNomlar | null;
  /** Shartnoma tomonlarining rahbarlari (kontragent.rahbar yoki tomon rekviziti) — tomon kaliti bo'yicha. */
  rahbarlar?: Partial<Record<ImzoTomonKalit, string | null>> | null;
  /** Kompaniya sukut qiymatlari (faqat tuzuvchi/tekshiruvchi olinadi). */
  kompaniya?: ImzoNomlar | null;
  /** O'z kompaniya profili; `ozTomon` — bu obyektda biz qaysi tomonmiz (aniq bo'lsa). */
  oz?: ImzoOzProfil | null;
  ozTomon?: ImzoTomonKalit | 'loyihachi' | null;
};

export type ImzoManba = 'registr' | 'shartnoma' | 'profil';
export type ImzoHal = { matn: string; manba: ImzoManba };

/**
 * Bitta resolver: obyekt/razdel reestri > shartnoma tomoni (tashkilot + rahbar) > o'z kompaniya profili > bo'sh.
 * Har qiymat qayerdan olingani bilan qaytadi (UI «manba» yozuvi uchun).
 */
export function obyektImzoHolati({ imzochilar, shartnoma, rahbarlar, oz, ozTomon }: ImzoManbalari): Partial<Record<ImzoTomonKalit, ImzoHal>> {
  const out: Partial<Record<ImzoTomonKalit, ImzoHal>> = {};
  for (const k of IMZO_TOMONLARI) {
    const reestr = imzochiMatni(imzochilar?.find((x) => x.rol === k)?.effektiv);
    if (reestr) { out[k] = { matn: reestr, manba: 'registr' }; continue; }
    const biz = ozTomon === k;
    const tashkilot = (shartnoma?.[k] ?? '').trim();
    if (tashkilot) {
      const matn = imzochiMatni({ tashkilot, lavozim: biz ? oz?.lavozim : null, fio: biz ? (oz?.rahbar || rahbarlar?.[k]) : rahbarlar?.[k] });
      if (matn) { out[k] = { matn, manba: 'shartnoma' }; continue; }
    }
    if (biz) {
      const matn = imzochiMatni({ tashkilot: oz?.tashkilot, lavozim: oz?.lavozim, fio: oz?.rahbar });
      if (matn) out[k] = { matn, manba: 'profil' };
    }
  }
  return out;
}

export function obyektImzoNomlari(m: ImzoManbalari): ImzoNomlar {
  const out: ImzoNomlar = {};
  for (const [k, h] of Object.entries(obyektImzoHolati(m)) as [ImzoTomonKalit, ImzoHal][]) out[k] = h.matn;
  for (const k of ['tuzuvchi', 'tekshiruvchi'] as const) {
    const v = (m.kompaniya?.[k] ?? '').trim();
    if (v) out[k] = v;
  }
  return out;
}

/** Shartnoma tomonlari rahbarlari: tomon rekviziti (shartnomaga xos) > kontragent reestri (kontragent_id, INN, nom bo'yicha). */
export function shartnomaRahbarlari(
  l: Liniya | null | undefined, obyektId: number,
  kontragentlar: ReadonlyArray<{ id: number; inn: string | null; nom: string; rahbar: string | null }> | null | undefined,
): Partial<Record<ImzoTomonKalit, string>> {
  if (!l) return {};
  const ob = l.obyektlar.find((o) => o.id === obyektId);
  const asosiy = l.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
  const qoshimcha = l.shartnomalar.filter((s) => !s.asosiy && s.obyektlar.includes(obyektId));
  const norm = (x: string | null | undefined) => (x ?? '').trim().toLocaleLowerCase('ru');
  const out: Partial<Record<ImzoTomonKalit, string>> = {};
  for (const t of [...(asosiy?.tomonlar ?? []), ...qoshimcha.flatMap((s) => s.tomonlar)]) {
    const kalit = Object.keys(imzoNomlariTomonlardan([t]))[0] as ImzoTomonKalit | undefined;
    if (!kalit || out[kalit]) continue;
    const rek = typeof t.rekvizit?.rahbar === 'string' ? t.rekvizit.rahbar.trim() : '';
    const kg = kontragentlar?.find((k) => (t.kontragent_id != null && k.id === t.kontragent_id) || (!!t.inn && norm(k.inn) === norm(t.inn)) || norm(k.nom) === norm(t.nom));
    const r = rek || (kg?.rahbar ?? '').trim();
    if (r) out[kalit] = r;
  }
  return out;
}

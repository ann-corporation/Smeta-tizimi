/**
 * Suhbat kontrakti v1 — Worker ↔ BFF ↔ klientlar (sayt, Android, Windows) uchun yagona shakl.
 * JSON sxema nusxasi: `kontrakt/v1/*.schema.json` (Ilovalar sessiyasi shu fayllardan Kotlin modellarini yozadi).
 * Bu fayl o'zgarsa — sxema fayli ham shu PR'da o'zgaradi (test/kontrakt.test.ts ikkalasini solishtiradi).
 */

export const KONTRAKT_VERSIYA = 1;

/** Cheklovlar (ADR §1). */
export const MATN_MAX = 4096;
export const NOM_MAX = 128;
export const GURUH_AZO_MAX = 200;
export const SAHIFA_MAX = 100;
export const SAHIFA_SUKUT = 50;
export const KORINISH_MAX = 120;
/** O'z xabarini tahrirlash/o'chirish muddati (Telegramdagidek 48 soat); guruh egasi/admini muddatsiz o'chiradi. */
export const TAHRIR_MUDDAT_MS = 48 * 3600_000;
/** «Kim qayergacha o'qidi» freymi faqat shuncha a'zogacha tarqatiladi (Free tarif: har kursor = a'zolar soni DO so'rovi). */
export const KURSOR_AZO_MAX = 20;
export const QIDIRUV_MIN = 2;
export const ESKIZ_MAX = 24_000;
/** Ruxsat etilgan reaksiyalar: bir odam — bir xabarga bitta. */
export const REAKSIYALAR = ['👍', '❤️', '✅', '👀', '🔥', '❓'] as const;
/** Suhbatga biriktiriladigan QURAI hujjatlari: manba jadvali va karta tanimaydigan eski klient ko'radigan matn (raqam/nom YO'Q — huquqsiz a'zoga chiqmasin). */
export const KARTA_BELGI = { t2_akt: '📄 F-2', t2_aosr: '📄 АОСР', t2_erp_taminot: '📄 Zayavka' } as const;
export type KartaJadval = keyof typeof KARTA_BELGI;
export type KartaHavola = { jadval: KartaJadval; id: number };
export type Uzatilgan = { muallif: number; vaqt: number };
export type Reaksiya = { e: string; u: number[] };
/** Foydalanuvchining shu suhbat uchun shaxsiy sozlamasi. */
export type SuhbatSozlama = { qadalgan: boolean; ovozsiz: boolean; arxiv: boolean };

export type SuhbatTuri = 'dm' | 'guruh';
/** 'bot' — AI ishtirokchi (Jarvis) uchun zaxira (ADR §5, M2). */
export type AzoRol = 'egasi' | 'admin' | 'azo' | 'bot';

/** BFF tekshirgan aktor: foydalanuvchi va uning FAOL kompaniyalari (yangi DB vakolatidan). */
export type Aktor = { u: number; kompaniyalar: number[] };

export type Xabar = {
  suhbat: string;
  seq: number;
  klient_id: string;
  muallif: number;
  vaqt: number;
  turi: 'matn' | 'media';
  matn: string | null;
  javob_seq: number | null;
  tahrirlandi: number | null;
  ochirildi: boolean;
  /** Media xabarida (PR4) — meta; fayl R2'da. Matnli xabarda maydon yo'q yoki null. */
  media?: MediaMeta | null;
  /** Uzatilgan (forward) xabar: asl muallif va vaqt. */
  forward?: Uzatilgan | null;
  /** QURAI hujjati: faqat havola. Nomi/holati har ko'ruvchi uchun BFF'dan alohida (huquqi bo'yicha) olinadi; `matn` = belgi [+ yangi qator + izoh]. */
  karta?: KartaHavola | null;
  reaksiyalar?: Reaksiya[];
};

/**
 * Media meta (PR4). Hajm egasining disk kvotasiga yoziladi: 1:1/shaxsiy guruhda yuboruvchi (foydalanuvchi),
 * kompaniya guruhida kompaniya. Hisob — Platforma disk/token yadrosi (_t2_hm_kvota_v1, t2_token_sarfla_v1); bu yerda faqat natija.
 */
export type MediaMeta = {
  kalit: string;
  sha256: string;
  bayt: number;
  mime: string;
  nom: string | null;
  eskiz: string | null;
  davomiylik_ms: number | null;
  hisob: { turi: 'foydalanuvchi' | 'kompaniya'; id: number };
};

/**
 * Kvota holati — media yuklashdan OLDIN (band qilish javobi) va KVOTA_TUGADI xatosida. Raqamlar Platformadan
 * (t2_token_sozlama: bepul hajm; ortiqcha narx tokenda). tasdiq_kerak=true — klient narxni ko'rsatadi va
 * `tasdiq:true` bilan qayta yuboradi; tasdiqsiz token yechilmaydi.
 */
export type KvotaHolat = {
  hisob: { turi: 'foydalanuvchi' | 'kompaniya'; id: number };
  ishlatilgan: number;
  limit: number;
  chegara: number;
  ortiqcha_bayt: number;
  narx_token: number | null;
  tasdiq_kerak: boolean;
};

export type SuhbatInfo = {
  id: string;
  turi: SuhbatTuri;
  nom: string | null;
  kompaniya_id: number | null;
  yaratuvchi: number;
  yaratildi: number;
  azolar: { u: number; rol: AzoRol; oqilgan: number }[];
  oxirgi_seq: number;
};

export type RoyxatElement = {
  suhbat: string;
  turi: SuhbatTuri;
  nom: string | null;
  kompaniya_id: number | null;
  /** 1:1 suhbatda ikkinchi odam (nomini BFF/klient o'zi topadi). */
  hamroh: number | null;
  oxirgi_seq: number;
  oxirgi_vaqt: number;
  oxirgi_muallif: number | null;
  oxirgi_korinish: string | null;
  oqilgan: number;
  oqilmagan: number;
};

/** Klient → server (WebSocket). */
export type WsKlient =
  | { t: 'yubor'; suhbat: string; klient_id: string; matn: string; javob_seq?: number | null }
  | { t: 'oqildi'; suhbat: string; seq: number };

/** Server → klient signali: klient tegishli so'rovni BIR marta yangilaydi (polling o'rniga). ersiya — yangi deploy. */
export const SIGNAL_TURLARI = ['bildirish', 'kutilmoqda', 'balans', 'versiya'] as const;
export type SignalTuri = (typeof SIGNAL_TURLARI)[number];

/** Server → klient (WebSocket). */
export type WsServer =
  | { t: 'salom'; v: number; u: number; oq?: Record<string, number>; /** Ovozsiz suhbatlar (faqat ?x=1 ulanishga): nishon sanog'iga kirmaydi. */ ov?: string[] }
  | { t: 'signal'; k: SignalTuri; kompaniya_id?: number | null; v?: string }
  | { t: 'xabar'; xabar: Xabar }
  | { t: 'royxat'; element: RoyxatElement }
  | { t: 'ack'; klient_id: string; suhbat: string; seq: number }
  | { t: 'xato'; kod: XatoKod; klient_id?: string }
  /** Quyidagi ikkitasi faqat `?x=1` bilan ulangan (kengaytmani biladigan) klientga boradi. */
  | { t: 'kursor'; suhbat: string; u: number; seq: number }
  | { t: 'sozlama'; suhbat: string; sozlama: SuhbatSozlama };

export const XATO_KODLARI = [
  'NOTOGRI_SOROV', 'AKTOR_YOQ', 'SUHBAT_TOPILMADI', 'AZO_EMAS', 'KOMPANIYA_YOPIQ', 'MATN_BOSH', 'MATN_UZUN',
  'KLIENT_ID_ZIDD', 'TURI_ZIDD', 'AZO_KOP', 'ICHKI_XATO', 'KVOTA_TUGADI', 'RUXSAT_YOQ', 'MUDDAT_OTDI',
] as const;
export type XatoKod = (typeof XATO_KODLARI)[number];

export class SuhbatXato extends Error {
  readonly kod: XatoKod;
  readonly status: number;
  constructor(kod: XatoKod, status = 400) { super(kod); this.kod = kod; this.status = status; }
}

/* ---------- validatorlar (tashqi kirish faqat shular orqali) ---------- */

const KLIENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SUHBAT_ID = /^(dm-[1-9]\d{0,18}-[1-9]\d{0,18}|g-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export const musbat = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^[1-9]\d{0,15}$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : null;
};
export const klientIdmi = (v: unknown): v is string => typeof v === 'string' && KLIENT_ID.test(v);
export const suhbatIdmi = (v: unknown): v is string => typeof v === 'string' && SUHBAT_ID.test(v);

/** 1:1 suhbat id — deterministik, shuning uchun ikki odam o'rtasida bitta suhbat (dublikat yo'q). */
export function dmId(a: number, b: number): string {
  if (a === b) throw new SuhbatXato('NOTOGRI_SOROV');
  return a < b ? `dm-${a}-${b}` : `dm-${b}-${a}`;
}
export const guruhId = (klientId: string): string => `g-${klientId}`;

/** dm id dan ikki a'zoni oladi (dm bo'lmasa null). */
export function dmAzolar(id: string): [number, number] | null {
  const m = /^dm-(\d+)-(\d+)$/.exec(id);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** Matnni tekshiradi: bo'sh emas, ≤ MATN_MAX; boshidagi/oxiridagi bo'shliq olib tashlanadi. */
export function matnTekshir(v: unknown): string {
  if (typeof v !== 'string') throw new SuhbatXato('NOTOGRI_SOROV');
  const m = v.replace(/\r\n?/g, '\n').trim();
  if (!m) throw new SuhbatXato('MATN_BOSH');
  if ([...m].length > MATN_MAX) throw new SuhbatXato('MATN_UZUN');
  return m;
}

export function nomTekshir(v: unknown): string {
  if (typeof v !== 'string') throw new SuhbatXato('NOTOGRI_SOROV');
  const m = v.replace(/\s+/g, ' ').trim();
  if (!m || [...m].length > NOM_MAX) throw new SuhbatXato('NOTOGRI_SOROV');
  return m;
}

export function wsKlientOqi(raw: unknown): WsKlient {
  let d: unknown;
  try { d = typeof raw === 'string' ? JSON.parse(raw) : null; } catch { d = null; }
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new SuhbatXato('NOTOGRI_SOROV');
  const o = d as Record<string, unknown>;
  if (!suhbatIdmi(o.suhbat)) throw new SuhbatXato('NOTOGRI_SOROV');
  if (o.t === 'yubor') {
    if (!klientIdmi(o.klient_id)) throw new SuhbatXato('NOTOGRI_SOROV');
    const javob = o.javob_seq == null ? null : musbat(o.javob_seq);
    if (o.javob_seq != null && javob === null) throw new SuhbatXato('NOTOGRI_SOROV');
    return { t: 'yubor', suhbat: o.suhbat, klient_id: o.klient_id, matn: matnTekshir(o.matn), javob_seq: javob };
  }
  if (o.t === 'oqildi') {
    const seq = musbat(o.seq);
    if (seq === null) throw new SuhbatXato('NOTOGRI_SOROV');
    return { t: 'oqildi', suhbat: o.suhbat, seq };
  }
  throw new SuhbatXato('NOTOGRI_SOROV');
}

/** Ro'yxatda ko'rinadigan qisqa matn (≤ KORINISH_MAX belgi, bir qator). */
export function korinish(matn: string | null): string | null {
  if (matn == null) return null;
  const bir = matn.replace(/\s+/g, ' ').trim();
  const b = [...bir];
  return b.length > KORINISH_MAX ? b.slice(0, KORINISH_MAX - 1).join('') + '…' : bir;
}

/** Xabarning ro'yxatdagi ko'rinishi: media — belgi + fayl nomi (+ izoh), o'chirilgan — null. */
export function xabarKorinishi(x: Xabar): string | null {
  if (x.ochirildi) return null;
  if (!x.media) return korinish(x.matn);
  const belgi = x.media.mime.startsWith('image/') ? '📷' : '📎';
  return korinish(`${belgi} ${x.matn ?? x.media.nom ?? ''}`);
}

const obyektmi = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** BFF yozgan media meta (klientdan kelmaydi: BFF faylni o'zi R2'ga yozib, metani o'zi tuzadi). */
export function mediaTekshir(v: unknown): MediaMeta {
  const h = obyektmi(v) && obyektmi(v.hisob) ? v.hisob : null;
  if (!obyektmi(v) || !h || typeof v.kalit !== 'string' || !v.kalit || v.kalit.length > 300 || typeof v.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(v.sha256)
    || musbat(v.bayt) === null || typeof v.mime !== 'string' || !v.mime || v.mime.length > 120 || (v.nom != null && (typeof v.nom !== 'string' || v.nom.length > 255))
    || (v.eskiz != null && (typeof v.eskiz !== 'string' || v.eskiz.length > ESKIZ_MAX || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.eskiz)))
    || (h.turi !== 'foydalanuvchi' && h.turi !== 'kompaniya') || musbat(h.id) === null) throw new SuhbatXato('NOTOGRI_SOROV');
  return {
    kalit: v.kalit, sha256: v.sha256, bayt: musbat(v.bayt)!, mime: v.mime, nom: (v.nom as string | null) ?? null, eskiz: (v.eskiz as string | null) ?? null,
    davomiylik_ms: null, hisob: { turi: h.turi, id: musbat(h.id)! },
  };
}
export function kartaTekshir(v: unknown): KartaHavola {
  const id = obyektmi(v) ? musbat(v.id) : null;
  if (!obyektmi(v) || id === null || typeof v.jadval !== 'string' || !Object.hasOwn(KARTA_BELGI, v.jadval)) throw new SuhbatXato('NOTOGRI_SOROV');
  return { jadval: v.jadval as KartaJadval, id };
}
export function uzatilganTekshir(v: unknown): Uzatilgan {
  const m = obyektmi(v) ? musbat(v.muallif) : null; const q = obyektmi(v) ? musbat(v.vaqt) : null;
  if (m === null || q === null) throw new SuhbatXato('NOTOGRI_SOROV');
  return { muallif: m, vaqt: q };
}

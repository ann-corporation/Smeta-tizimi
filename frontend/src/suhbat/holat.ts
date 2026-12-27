/**
 * Suhbatlar ekranining sof holati (React yo'q): ro'yxat, ochiq suhbat xabarlari, yuborilayotgan (navbatdagi) xabarlar.
 * Server freymlari (WS) va HTTP javoblari shu reducer orqali birlashadi — takror freym yoki ack holatni buzmaydi
 * (xabar seq bo'yicha, navbatdagisi klient_id bo'yicha birlashtiriladi). Kontrakt: workers/suhbat/kontrakt/v1.
 */
import type { KartaHavola, RoyxatElement, SuhbatInfo, SuhbatSozlama, WsServer, Xabar } from '../../../workers/suhbat/src/kontrakt';

export type { KartaHavola, RoyxatElement, SuhbatInfo, SuhbatSozlama, Xabar };
export type Profil = { id: number; ism: string; username?: string | null; avatar_rang?: string | null };

/** Klientda hali server tasdiqlamagan xabar (oflayn navbat). Fayl faqat shu varaq xotirasida; matn va hujjat kartasi varaq yopilsa ham saqlanadi. */
export type Kutilayotgan = {
  klient_id: string; suhbat: string; matn: string; javob_seq: number | null; vaqt: number; xato?: string;
  fayl?: { nom: string; bayt: number; rasm: boolean }; karta?: KartaHavola;
  /** Avtomatik yuborish hisobi (varaq qayta ochilsa ham saqlanadi): urinishlar, birinchisining vaqti, keyingisi qachondan keyin. */
  urinish?: number; birinchi?: number; keyingi?: number;
};

export type SuhbatHolat = {
  men: number | null;
  royxat: RoyxatElement[];
  profillar: Record<string, Profil>;
  /** suhbat id -> seq bo'yicha tartiblangan xabarlar (faqat yuklanganlari). */
  xabarlar: Record<string, Xabar[]>;
  /** suhbat id -> eski tarix bormi. */
  yana: Record<string, boolean>;
  kutilayotgan: Kutilayotgan[];
  /** suhbat id -> qadalgan/ovozsiz/arxiv. null — server bu imkoniyatlarni hali bilmaydi: tahrir, fayl, qadash kabi tugmalar ko'rsatilmaydi. */
  sozlamalar: Record<string, SuhbatSozlama> | null;
  /** suhbat id -> a'zo id -> qaysi xabargacha o'qigan. */
  kursorlar: Record<string, Record<number, number>>;
};

export const SUKUT_SOZLAMA: SuhbatSozlama = { qadalgan: false, ovozsiz: false, arxiv: false };
export const sozlamasi = (h: Pick<SuhbatHolat, 'sozlamalar'>, id: string): SuhbatSozlama => h.sozlamalar?.[id] ?? SUKUT_SOZLAMA;

export const BOSH_HOLAT: SuhbatHolat = { men: null, royxat: [], profillar: {}, xabarlar: {}, yana: {}, kutilayotgan: [], sozlamalar: null, kursorlar: {} };

export type Harakat =
  | { t: 'royxat_keldi'; men: number; royxat: RoyxatElement[]; profillar: Record<string, Profil>; sozlamalar?: Record<string, SuhbatSozlama> }
  | { t: 'info_keldi'; info: SuhbatInfo; profillar: Record<string, Profil> }
  | { t: 'sozlandi'; suhbat: string; sozlama: SuhbatSozlama }
  | { t: 'xabar_ozgardi'; xabar: Xabar }
  | { t: 'kutilgan_olib'; klient_id: string }
  | { t: 'profillar'; profillar: Record<string, Profil> }
  | { t: 'tarix_keldi'; suhbat: string; xabarlar: Xabar[]; yana: boolean; /** Oxirgi sahifa: orada bo'shliq qolgan bo'lsa eski qism tashlanadi (qaytadan yuklanadi). */ oxirgi?: boolean }
  | { t: 'kutilmoqda'; k: Kutilayotgan }
  | { t: 'kutilgan_xato'; klient_id: string; xato: string }
  | { t: 'kutilgan_qayta'; klient_id: string }
  | { t: 'kutilgan_urinish'; klient_id: string; urinish: number; birinchi: number; keyingi: number }
  | { t: 'server'; f: WsServer };

const tartibla = (r: RoyxatElement[]) => [...r].sort((a, b) => b.oxirgi_vaqt - a.oxirgi_vaqt || a.suhbat.localeCompare(b.suhbat));

/** Xabarlarni seq bo'yicha birlashtiradi (keyingisi ustun — tahrir/o'chirish ham shu yo'l bilan keladi). */
export function xabarQosh(mavjud: Xabar[] | undefined, yangi: Xabar[]): Xabar[] {
  const m = new Map<number, Xabar>();
  for (const x of mavjud ?? []) m.set(x.seq, x);
  for (const x of yangi) m.set(x.seq, x);
  return [...m.values()].sort((a, b) => a.seq - b.seq);
}

function elementQosh(royxat: RoyxatElement[], e: RoyxatElement): RoyxatElement[] {
  const bor = royxat.find(r => r.suhbat === e.suhbat);
  // Eski freym yangisini bosib ketmasin (seq va kursor faqat oldinga).
  if (bor && (bor.oxirgi_seq > e.oxirgi_seq || (bor.oxirgi_seq === e.oxirgi_seq && bor.oqilgan > e.oqilgan))) return royxat;
  return tartibla([...royxat.filter(r => r.suhbat !== e.suhbat), e]);
}

export function reducer(h: SuhbatHolat, a: Harakat): SuhbatHolat {
  switch (a.t) {
    case 'royxat_keldi':
      return { ...h, men: a.men, royxat: tartibla(a.royxat), profillar: { ...h.profillar, ...a.profillar },
        sozlamalar: a.sozlamalar && typeof a.sozlamalar === 'object' ? a.sozlamalar : null };
    case 'info_keldi': {
      const k = { ...h.kursorlar[a.info.id] };
      for (const z of a.info.azolar) k[z.u] = Math.max(k[z.u] ?? 0, z.oqilgan);
      return { ...h, profillar: { ...h.profillar, ...a.profillar }, kursorlar: { ...h.kursorlar, [a.info.id]: k } };
    }
    case 'sozlandi':
      return h.sozlamalar ? { ...h, sozlamalar: { ...h.sozlamalar, [a.suhbat]: a.sozlama } } : h;
    case 'xabar_ozgardi':
      return h.xabarlar[a.xabar.suhbat]?.some(x => x.seq === a.xabar.seq) ? { ...h, xabarlar: { ...h.xabarlar, [a.xabar.suhbat]: xabarQosh(h.xabarlar[a.xabar.suhbat], [a.xabar]) } } : h;
    case 'kutilgan_olib':
      return { ...h, kutilayotgan: h.kutilayotgan.filter(k => k.klient_id !== a.klient_id) };
    case 'profillar':
      return { ...h, profillar: { ...h.profillar, ...a.profillar } };
    case 'tarix_keldi': {
      const bor = h.xabarlar[a.suhbat];
      const uzilgan = a.oxirgi === true && !!bor?.length && !!a.xabarlar.length && a.xabarlar[0].seq > bor[bor.length - 1].seq + 1;
      // Oxirgi sahifa qayta olinganda ilgari yuklangan eski qism saqlanadi, «eskisi bormi» ham shu eski qismga tegishli
      const yana = a.oxirgi === true && !!bor?.length && !uzilgan && bor[0].seq < (a.xabarlar[0]?.seq ?? 0) ? !!h.yana[a.suhbat] : a.yana;
      return { ...h, xabarlar: { ...h.xabarlar, [a.suhbat]: uzilgan ? a.xabarlar : xabarQosh(bor, a.xabarlar) }, yana: { ...h.yana, [a.suhbat]: yana } };
    }
    case 'kutilmoqda':
      return h.kutilayotgan.some(k => k.klient_id === a.k.klient_id) ? h : { ...h, kutilayotgan: [...h.kutilayotgan, a.k] };
    case 'kutilgan_xato':
      return { ...h, kutilayotgan: h.kutilayotgan.map(k => (k.klient_id === a.klient_id ? { ...k, xato: a.xato } : k)) };
    case 'kutilgan_qayta':
      return { ...h, kutilayotgan: h.kutilayotgan.map(k => (k.klient_id === a.klient_id ? { ...k, xato: undefined, urinish: undefined, birinchi: undefined, keyingi: undefined } : k)) };
    case 'kutilgan_urinish':
      return { ...h, kutilayotgan: h.kutilayotgan.map(k => (k.klient_id === a.klient_id ? { ...k, urinish: a.urinish, birinchi: a.birinchi, keyingi: a.keyingi } : k)) };
    case 'server': {
      const f = a.f;
      if (f.t === 'salom') return { ...h, men: f.u };
      if (f.t === 'royxat') return { ...h, royxat: elementQosh(h.royxat, f.element) };
      if (f.t === 'xabar') {
        const x = f.xabar;
        return {
          ...h,
          // Ochilmagan suhbat tarixini to'ldirmaymiz (ochilganda tarix yuklanadi), lekin ochilganiga qo'shamiz.
          xabarlar: h.xabarlar[x.suhbat] ? { ...h.xabarlar, [x.suhbat]: xabarQosh(h.xabarlar[x.suhbat], [x]) } : h.xabarlar,
          kutilayotgan: h.kutilayotgan.filter(k => k.klient_id !== x.klient_id),
        };
      }
      if (f.t === 'ack') return { ...h, kutilayotgan: h.kutilayotgan.filter(k => k.klient_id !== f.klient_id) };
      if (f.t === 'kursor') return { ...h, kursorlar: { ...h.kursorlar, [f.suhbat]: { ...h.kursorlar[f.suhbat], [f.u]: Math.max(h.kursorlar[f.suhbat]?.[f.u] ?? 0, f.seq) } } };
      if (f.t === 'sozlama') return reducer(h, { t: 'sozlandi', suhbat: f.suhbat, sozlama: f.sozlama });
      if (f.t === 'xato' && f.klient_id) return reducer(h, { t: 'kutilgan_xato', klient_id: f.klient_id, xato: f.kod });
      return h;
    }
  }
}

/** Jami o'qilmaganlar (tab nishoni uchun); ovozsiz qilingan suhbat sanalmaydi. */
export const jamiOqilmagan = (h: SuhbatHolat): number => h.royxat.reduce((s, e) => s + (sozlamasi(h, e.suhbat).ovozsiz ? 0 : e.oqilmagan), 0);

/** Boshqalar qayergacha o'qigan: kursor yoki o'zi yozgan oxirgi xabar (yozgan odam oldingilarini ko'rgan). Guruhda — kamida bitta odam. */
export function oqilganGacha(h: SuhbatHolat, suhbat: string): number {
  let m = 0;
  for (const [u, seq] of Object.entries(h.kursorlar[suhbat] ?? {})) if (Number(u) !== h.men && seq > m) m = seq;
  for (const x of h.xabarlar[suhbat] ?? []) if (x.muallif !== h.men && x.seq > m) m = x.seq;
  return m;
}

/** Qadalganlar tepada; qolgani mavjud tartibda. */
export const qadalganOldin = (h: SuhbatHolat, r: RoyxatElement[]): RoyxatElement[] =>
  (h.sozlamalar ? [...r.filter(e => sozlamasi(h, e.suhbat).qadalgan), ...r.filter(e => !sozlamasi(h, e.suhbat).qadalgan)] : r);

/** Ro'yxatdagi sarlavha: guruh — nomi; 1:1 — hamroh ismi. */
export function suhbatNomi(h: SuhbatHolat, e: Pick<RoyxatElement, 'turi' | 'nom' | 'hamroh'>, nomalum: string): string {
  if (e.turi === 'guruh') return e.nom ?? nomalum;
  return (e.hamroh != null && h.profillar[String(e.hamroh)]?.ism) || nomalum;
}

/** Ro'yxat ichida qidiruv (lotin/kirill farqisiz — qidiruvKaliti chaqiruvchi tomonidan beriladi). */
export function royxatFiltr(h: SuhbatHolat, soz: string, kalit: (s: string) => string, nomalum: string): RoyxatElement[] {
  const q = kalit(soz);
  if (!q) return h.royxat;
  return h.royxat.filter(e => kalit(suhbatNomi(h, e, nomalum) + ' ' + (e.oxirgi_korinish ?? '')).includes(q));
}

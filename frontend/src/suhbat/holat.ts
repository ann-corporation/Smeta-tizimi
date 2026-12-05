/**
 * Suhbatlar ekranining sof holati (React yo'q): ro'yxat, ochiq suhbat xabarlari, yuborilayotgan (navbatdagi) xabarlar.
 * Server freymlari (WS) va HTTP javoblari shu reducer orqali birlashadi — takror freym yoki ack holatni buzmaydi
 * (xabar seq bo'yicha, navbatdagisi klient_id bo'yicha birlashtiriladi). Kontrakt: workers/suhbat/kontrakt/v1.
 */
import type { RoyxatElement, WsServer, Xabar } from '../../../workers/suhbat/src/kontrakt';

export type { RoyxatElement, Xabar };
export type Profil = { id: number; ism: string; username?: string | null; avatar_rang?: string | null };

/** Klientda hali server tasdiqlamagan xabar (oflayn navbat). */
export type Kutilayotgan = { klient_id: string; suhbat: string; matn: string; javob_seq: number | null; vaqt: number; xato?: string };

export type SuhbatHolat = {
  men: number | null;
  royxat: RoyxatElement[];
  profillar: Record<string, Profil>;
  /** suhbat id -> seq bo'yicha tartiblangan xabarlar (faqat yuklanganlari). */
  xabarlar: Record<string, Xabar[]>;
  /** suhbat id -> eski tarix bormi. */
  yana: Record<string, boolean>;
  kutilayotgan: Kutilayotgan[];
};

export const BOSH_HOLAT: SuhbatHolat = { men: null, royxat: [], profillar: {}, xabarlar: {}, yana: {}, kutilayotgan: [] };

export type Harakat =
  | { t: 'royxat_keldi'; men: number; royxat: RoyxatElement[]; profillar: Record<string, Profil> }
  | { t: 'profillar'; profillar: Record<string, Profil> }
  | { t: 'tarix_keldi'; suhbat: string; xabarlar: Xabar[]; yana: boolean }
  | { t: 'kutilmoqda'; k: Kutilayotgan }
  | { t: 'kutilgan_xato'; klient_id: string; xato: string }
  | { t: 'kutilgan_qayta'; klient_id: string }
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
      return { ...h, men: a.men, royxat: tartibla(a.royxat), profillar: { ...h.profillar, ...a.profillar } };
    case 'profillar':
      return { ...h, profillar: { ...h.profillar, ...a.profillar } };
    case 'tarix_keldi':
      return { ...h, xabarlar: { ...h.xabarlar, [a.suhbat]: xabarQosh(h.xabarlar[a.suhbat], a.xabarlar) }, yana: { ...h.yana, [a.suhbat]: a.yana } };
    case 'kutilmoqda':
      return h.kutilayotgan.some(k => k.klient_id === a.k.klient_id) ? h : { ...h, kutilayotgan: [...h.kutilayotgan, a.k] };
    case 'kutilgan_xato':
      return { ...h, kutilayotgan: h.kutilayotgan.map(k => (k.klient_id === a.klient_id ? { ...k, xato: a.xato } : k)) };
    case 'kutilgan_qayta':
      return { ...h, kutilayotgan: h.kutilayotgan.map(k => (k.klient_id === a.klient_id ? { ...k, xato: undefined } : k)) };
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
      if (f.t === 'xato' && f.klient_id) return reducer(h, { t: 'kutilgan_xato', klient_id: f.klient_id, xato: f.kod });
      return h;
    }
  }
}

/** Jami o'qilmaganlar (tab nishoni uchun). */
export const jamiOqilmagan = (h: SuhbatHolat): number => h.royxat.reduce((s, e) => s + e.oqilmagan, 0);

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

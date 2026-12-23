/**
 * Logist doskasi (sof): server javobini tekshirish, kechikish qoidasi, holat guruhlari, bir gaplik xulosa.
 * Kechikish: yetkazilmagan va muddati o'tgan. Muddat — kerak_vaqt; yo'q bo'lsa sana_gacha kunining oxiri (Toshkent); ikkalasi yo'q — noma'lum (kechikkan emas).
 */
import type { Nuqta } from '../transport/geo';
import { nuqtaOl } from './joylar';

export type DoskaBron = { id: number; qadam: string; haydovchi: string | null; telefon: string | null; mashina: string | null };
export type DoskaYuk = {
  id: number; nom: string; holat: string; tonna: number | null; hajm_m3: number | null; a_nom: string | null; a: Nuqta | null; b_nom: string | null; b: Nuqta | null;
  obyekt_id: number | null; sana_dan: string | null; sana_gacha: string | null; kerak_vaqt: string | null; takliflar: number; bekat_jami: number; bekat_tushirildi: number;
  bron: DoskaBron | null; joy: (Nuqta & { vaqt: string }) | null;
};
export type DoskaMashina = { id: number; nom: string; raqam: string | null; turi: string | null; yuk_t: number | null; holat: 'bosh' | 'band' | 'remontda' | 'nofaol' };
export type Doska = { yuklar: DoskaYuk[]; mashinalar: DoskaMashina[] };

const son = (v: unknown): number | null => (v == null || v === '' || typeof v === 'boolean' ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const matn = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const MASHINA_HOLAT = ['bosh', 'band', 'remontda', 'nofaol'] as const;

export function yukQatori(x: unknown): DoskaYuk | null {
  const o = (x ?? {}) as Record<string, unknown>; const id = son(o.id), holat = matn(o.holat);
  if (id == null || !holat) return null;
  const b = o.bron && typeof o.bron === 'object' ? o.bron as Record<string, unknown> : null; const bid = b ? son(b.id) : null;
  const j = o.joy && typeof o.joy === 'object' ? o.joy as Record<string, unknown> : null; const jp = j ? nuqtaOl(j.lat, j.lng) : null; const jv = j ? matn(j.vaqt) : null;
  return {
    id, nom: matn(o.nom) ?? '', holat, tonna: son(o.tonna), hajm_m3: son(o.hajm_m3), a_nom: matn(o.a_nom), a: nuqtaOl(o.a_lat, o.a_lng), b_nom: matn(o.b_nom), b: nuqtaOl(o.b_lat, o.b_lng),
    obyekt_id: son(o.obyekt_id), sana_dan: matn(o.sana_dan), sana_gacha: matn(o.sana_gacha), kerak_vaqt: matn(o.kerak_vaqt), takliflar: son(o.takliflar ?? o.faol_takliflar) ?? 0,
    bekat_jami: son(o.bekat_jami) ?? 0, bekat_tushirildi: son(o.bekat_tushirildi) ?? 0,
    bron: b && bid != null ? { id: bid, qadam: matn(b.qadam) ?? 'bron', haydovchi: matn(b.haydovchi), telefon: matn(b.telefon), mashina: matn(b.mashina) } : null,
    joy: jp && jv ? { ...jp, vaqt: jv } : null,
  };
}
export function doskaTekshir(x: unknown): Doska {
  const o = x as { yuklar?: unknown; mashinalar?: unknown } | null;
  if (!o || !Array.isArray(o.yuklar) || !Array.isArray(o.mashinalar)) throw new Error('doska');
  return {
    yuklar: o.yuklar.flatMap((q) => { const y = yukQatori(q); return y ? [y] : []; }),
    mashinalar: o.mashinalar.flatMap((q): DoskaMashina[] => {
      const m = (q ?? {}) as Record<string, unknown>; const id = son(m.id), h = m.holat as DoskaMashina['holat'];
      return id == null || !MASHINA_HOLAT.includes(h) ? [] : [{ id, nom: matn(m.nom) ?? '', raqam: matn(m.raqam), turi: matn(m.turi), yuk_t: son(m.yuk_t), holat: h }];
    }),
  };
}

const KUTILADI = new Set(['elon', 'takliflar', 'bron', 'yolda']);
/** Doskada muddat: «23.12 18:30» (soat noma'lum bo'lsa — faqat kun). Toshkent vaqti. */
export function qisqaMuddat(iso: string, soat = true): string {
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00+05:00' : iso);
  if (!Number.isFinite(d.getTime())) return iso;
  const q = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((p) => [p.type, p.value]));
  return `${q.day}.${q.month}${soat && iso.length > 10 ? ` ${q.hour}:${q.minute}` : ''}`;
}

/** Muddat (ms) yoki null — noma'lum. */
export function muddat(y: Pick<DoskaYuk, 'kerak_vaqt' | 'sana_gacha'>): number | null {
  const v = y.kerak_vaqt ? Date.parse(y.kerak_vaqt) : y.sana_gacha ? Date.parse(`${y.sana_gacha.slice(0, 10)}T23:59:59+05:00`) : NaN;
  return Number.isFinite(v) ? v : null;
}
/** Kechikish, daqiqa. null — kechikmagan yoki muddat noma'lum. */
export function kechikish(y: Pick<DoskaYuk, 'holat' | 'kerak_vaqt' | 'sana_gacha'>, hozir: number): number | null {
  if (!KUTILADI.has(y.holat)) return null;
  const m = muddat(y);
  return m != null && hozir > m ? Math.floor((hozir - m) / 60_000) : null;
}

export type DoskaGuruh = 'kechikkan' | 'haydovchisiz' | 'yolda' | 'yetkazildi' | 'qoralama';
export function guruhi(y: DoskaYuk, hozir: number): DoskaGuruh | null {
  if (kechikish(y, hozir) != null) return 'kechikkan';
  if (y.holat === 'elon' || y.holat === 'takliflar') return 'haydovchisiz';
  if (y.holat === 'bron' || y.holat === 'yolda') return 'yolda';
  if (y.holat === 'yetkazildi' || y.holat === 'yopildi') return 'yetkazildi';
  return y.holat === 'qoralama' ? 'qoralama' : null;
}
export type Xulosa = { sonlar: Record<DoskaGuruh, number>; bosh: { kalit: string; n?: number; ohang: 'xavf' | 'diqqat' | 'tinch' } };
/** Birinchi gap — eng muhim narsa: kechikkan > haydovchisiz > yo'lda > hammasi joyida. */
export function xulosa(yuklar: readonly DoskaYuk[], hozir: number): Xulosa {
  const sonlar: Record<DoskaGuruh, number> = { kechikkan: 0, haydovchisiz: 0, yolda: 0, yetkazildi: 0, qoralama: 0 };
  for (const y of yuklar) { const g = guruhi(y, hozir); if (g) sonlar[g] += 1; }
  const bosh: Xulosa['bosh'] = sonlar.kechikkan ? { kalit: '{n} ta reys kechikyapti', n: sonlar.kechikkan, ohang: 'xavf' }
    : sonlar.haydovchisiz ? { kalit: '{n} ta yukka haydovchi topilmagan', n: sonlar.haydovchisiz, ohang: 'diqqat' }
      : sonlar.yolda ? { kalit: '{n} ta reys yo‘lda, kechikish yo‘q', n: sonlar.yolda, ohang: 'tinch' } : { kalit: 'Hozir ochiq reys yo‘q', ohang: 'tinch' };
  return { sonlar, bosh };
}
/** Oxirgi joy 10 daqiqadan eski bo'lsa — «hozir shu yerda» deb ko'rsatilmaydi. */
export const joyYangi = (vaqt: string, hozir: number): boolean => { const v = Date.parse(vaqt); return Number.isFinite(v) && hozir - v <= 10 * 60_000; };
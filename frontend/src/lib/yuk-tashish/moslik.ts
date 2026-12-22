/**
 * Yuk-taksi moslik funksiyasi (docs/YUK_TAKSI.md, «moslash» qadami): yuk va mashina/haydovchi qanchalik mos — sig'im, mashina turi, masofa, joy yangiligi.
 * SOF funksiya: tarmoq, sana yoki pul yo'q. Server bilan bir xil qoida: sig'im yetmasa (yuk_t < tonna) qabul qilib bo'lmaydi (t2_yb_taklif_ber_v1 SIGIM_YETMAYDI).
 * Masofa: koordinata bo'lsa haversine (to'g'ri chiziq; yo'l emas). Joy eskirgan (JOY_ESKIRISH_DAQ dan oshgan) bo'lsa masofa HISOBLANMAYDI — taxminiy joy yo'q.
 * Noma'lum (NULL) qiymat 0 emas: «nomalum» bo'lib qoladi va tartibda aniq mos keladiganlardan keyin turadi.
 */
import { chiziqMasofaKm } from './geo';

export const JOY_ESKIRISH_DAQ = 10;

export type MoslikMashina = { yuk_t: number | null; yuk_m3?: number | null; turi?: string | null };
export type MoslikYuk = { tonna: number | null; hajm_m3?: number | null; mashina_sinf?: string | null; a_lat?: number | null; a_lng?: number | null };
/** Haydovchining oxirgi ma'lum joyi va vaqti (ISO). vaqt yo'q joy — eskirgan hisoblanadi. */
export type MoslikJoy = { lat: number; lng: number; vaqt: string | null } | null;

export type Sigim = 'mos' | 'yetmaydi' | 'nomalum';
export type TurMoslik = 'mos' | 'boshqa' | 'nomalum';
export type JoyHolat = 'yangi' | 'eskirgan' | 'yoq';
export type Moslik = { sigim: Sigim; tur: TurMoslik; joy: JoyHolat; km: number | null; mumkin: boolean };

/** Yuk sinfi (t2_yb_yuk.mashina_sinf) → qaysi mashina turlari (t2_yb_mashina.turi) shu sinfga kiradi. Sinf faqat og'irlik bo'lsa — tur cheklovi yo'q. */
const SINF_TUR: Readonly<Record<string, readonly string[] | null>> = {
  yengil: null, kichik: null, orta: null, katta: null,
  samosval: ['samosval'], tent: ['tent'], ref: ['ref'],
};

const musbat = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** Joy yangimi: vaqt bor va hozirdan JOY_ESKIRISH_DAQ daqiqadan eski emas (kelajakdagi vaqt — soat farqi, yangi deb olinadi). */
export function joyHolati(joy: MoslikJoy, hozirMs: number, chegaraDaq = JOY_ESKIRISH_DAQ): JoyHolat {
  if (!joy || !Number.isFinite(joy.lat) || !Number.isFinite(joy.lng)) return 'yoq';
  const t = joy.vaqt ? Date.parse(joy.vaqt) : NaN;
  if (!Number.isFinite(t)) return 'eskirgan';
  return hozirMs - t > chegaraDaq * 60_000 ? 'eskirgan' : 'yangi';
}

function bittaSigim(m: MoslikMashina, y: MoslikYuk): Sigim {
  const t = musbat(y.tonna), h = musbat(y.hajm_m3), mt = musbat(m.yuk_t), mh = musbat(m.yuk_m3);
  if (t != null && mt != null && mt < t) return 'yetmaydi';
  if (h != null && mh != null && mh < h) return 'yetmaydi';
  if ((t != null && mt != null) || (h != null && mh != null)) return 'mos';
  return 'nomalum';
}

function bittaTur(m: MoslikMashina, y: MoslikYuk): TurMoslik {
  if (!y.mashina_sinf) return 'mos';
  const ruxsat = SINF_TUR[y.mashina_sinf];
  if (ruxsat === undefined) return 'nomalum';
  if (ruxsat === null) return 'mos';
  if (!m.turi) return 'nomalum';
  return ruxsat.includes(m.turi) ? 'mos' : 'boshqa';
}

const SIGIM_DARAJA: Record<Sigim, number> = { mos: 2, nomalum: 1, yetmaydi: 0 };
const TUR_DARAJA: Record<TurMoslik, number> = { mos: 2, nomalum: 1, boshqa: 0 };

/**
 * Bitta yuk uchun haydovchining eng mos mashinasi bo'yicha natija. Mashina yo'q — sig'im/tur «nomalum».
 * mumkin = false faqat aniq to'siqda: sig'im yetmaydi (server ham rad etadi). Mashina turi boshqa — ogohlantirish, to'siq emas (yuk egasi «ixtiyoriy» deb tanlagan).
 */
export function yukMoslik(y: MoslikYuk, mashinalar: readonly MoslikMashina[], joy: MoslikJoy, hozirMs: number): Moslik {
  let sigim: Sigim = 'nomalum', tur: TurMoslik = mashinalar.length ? bittaTur(mashinalar[0], y) : (y.mashina_sinf ? 'nomalum' : 'mos');
  let eng = -1;
  for (const m of mashinalar) {
    const s = bittaSigim(m, y), tr = bittaTur(m, y);
    const d = SIGIM_DARAJA[s] * 3 + TUR_DARAJA[tr];
    if (d > eng) { eng = d; sigim = s; tur = tr; }
  }
  const jh = joyHolati(joy, hozirMs);
  const km = jh === 'yangi' && joy && y.a_lat != null && y.a_lng != null && Number.isFinite(y.a_lat) && Number.isFinite(y.a_lng)
    ? chiziqMasofaKm({ lat: joy.lat, lng: joy.lng }, { lat: y.a_lat, lng: y.a_lng }) : null;
  return { sigim, tur, joy: jh, km, mumkin: sigim !== 'yetmaydi' };
}

/**
 * Takliflar tartibi: avval qabul qilib bo'ladiganlar; ichida sig'im mos > noma'lum, tur mos > noma'lum > boshqa; keyin masofa (ma'lum masofa noma'lumdan oldin,
 * kichigi birinchi); teng bo'lsa `zaxiraKm` (server hisoblagan masofa, masalan joydan_km) va id. Kirish massivi o'zgarmaydi.
 */
export function moslikBilanTartib<T extends { id: number }>(q: readonly T[], moslik: (x: T) => Moslik, zaxiraKm?: (x: T) => number | null): Array<T & { moslik: Moslik }> {
  const r = q.map((x) => ({ ...x, moslik: moslik(x) }));
  const km = (x: T & { moslik: Moslik }) => x.moslik.km ?? (zaxiraKm ? zaxiraKm(x) : null);
  return r.sort((a, b) => {
    if (a.moslik.mumkin !== b.moslik.mumkin) return a.moslik.mumkin ? -1 : 1;
    const s = SIGIM_DARAJA[b.moslik.sigim] - SIGIM_DARAJA[a.moslik.sigim]; if (s) return s;
    const t = TUR_DARAJA[b.moslik.tur] - TUR_DARAJA[a.moslik.tur]; if (t) return t;
    const ka = km(a), kb = km(b);
    if (ka != null && kb != null && ka !== kb) return ka - kb;
    if ((ka == null) !== (kb == null)) return ka == null ? 1 : -1;
    return a.id - b.id;
  });
}

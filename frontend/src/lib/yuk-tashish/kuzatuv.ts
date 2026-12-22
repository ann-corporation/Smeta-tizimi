/**
 * Yuk egasi kuzatuv kartasi uchun SOF funksiyalar (docs/YUK_TAKSI.md): javobni chegarada tekshirish, holat chizig'i, oxirgi ma'lum joy.
 * Joy qoidasi: joy faqat server bergan nuqta va vaqt; eskirgan bo'lsa nuqta KO'RSATILMAYDI («ma'lumot yo'q» + oxirgi signal vaqti) — taxminiy joy yo'q.
 * Server: t2_yb_p2_ega_kuzat_v1 (20261216410000). Pul bu yerda yo'q.
 */
import type { EgaKuzat, YtQadam } from '../../api/t2-yuk-tashish';
import { JOY_ESKIRISH_DAQ } from './moslik';

const obyekt = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const sonmi = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** /api/yuk-tashish ega_kuzat natijasini tekshiradi. Kutilgan shakl bo'lmasa Error (sahifa yiqilmaydi: chaqiruvchi xato holatini ko'rsatadi). */
export function egaKuzatTekshir(x: unknown): EgaKuzat {
  if (!obyekt(x) || typeof x.yuk_holat !== 'string') throw new Error('JAVOB_NOTOGRI');
  const bron = x.bron == null ? null : x.bron;
  if (bron !== null && (!obyekt(bron) || typeof bron.qadam !== 'string' || typeof bron.holat !== 'string')) throw new Error('JAVOB_NOTOGRI');
  let joy: EgaKuzat['joy'] = null;
  if (x.joy != null) {
    const j = x.joy;
    if (!obyekt(j) || !sonmi(Number(j.lat)) || !sonmi(Number(j.lng)) || typeof j.vaqt !== 'string') throw new Error('JAVOB_NOTOGRI');
    if (j.iz != null && !Array.isArray(j.iz)) throw new Error('JAVOB_NOTOGRI');
    const iz = (Array.isArray(j.iz) ? j.iz : []).filter((p): p is [number, number, number] => Array.isArray(p) && sonmi(Number(p[0])) && sonmi(Number(p[1])))
      .map((p) => [Number(p[0]), Number(p[1]), Number(p[2] ?? 0)] as [number, number, number]);
    joy = { ...(j as object), lat: Number(j.lat), lng: Number(j.lng), vaqt: j.vaqt, soniya_oldin: sonmi(j.soniya_oldin) ? j.soniya_oldin : 0, iz } as NonNullable<EgaKuzat['joy']>;
  }
  return { ...(x as object), yuk_holat: x.yuk_holat, buyurtma_id: sonmi(x.buyurtma_id) ? x.buyurtma_id : null, qabul_so_rov: x.qabul_so_rov === true, bron: bron as EgaKuzat['bron'], joy } as EgaKuzat;
}

export type ChiziqQadam = { kalit: string; nom: string; holat: 'otdi' | 'joriy' | 'kutilmoqda' };
const QADAMLAR: ReadonlyArray<{ kalit: string; nom: string }> = [
  { kalit: 'elon', nom: 'Haydovchi qidirilmoqda' },
  { kalit: 'bron', nom: 'Haydovchi qabul qildi' },
  { kalit: 'keldi', nom: 'Yuklash joyiga keldi' },
  { kalit: 'yuklandi', nom: 'Yuklandi' },
  { kalit: 'yolda', nom: 'Yo‘lda' },
  { kalit: 'yetkazdi', nom: 'Yetkazildi' },
  { kalit: 'yopildi', nom: 'Yopildi' },
];
export const YAKUNIY_ALOHIDA: Readonly<Record<string, string>> = { bekor: 'Bekor qilingan', muddat_tugadi: 'Muddati tugadi', nizo: 'Nizo ochilgan', qoralama: 'Qoralama' };

/** Joriy qadam indeksi: bron bo'lsa uning qadami (yuk yopilgan bo'lsa — yopildi); bo'lmasa e'lon bosqichi. */
function joriyIndeks(yukHolat: string, qadam: YtQadam | null): number {
  if (yukHolat === 'yopildi') return QADAMLAR.length - 1;
  if (qadam) { const i = QADAMLAR.findIndex((q) => q.kalit === qadam); if (i >= 0) return i; }
  return 0;
}

/** Holat chizig'i. Bekor/nizo/muddat tugagan yuk uchun alohida yakuniy holat matni qaytadi (chiziq to'xtagan joyida qoladi). */
export function holatChizigi(d: Pick<EgaKuzat, 'yuk_holat' | 'bron'>): { qadamlar: ChiziqQadam[]; alohida: string | null } {
  const i = joriyIndeks(d.yuk_holat, d.bron?.qadam ?? null);
  const tugadi = d.yuk_holat === 'yopildi';
  return {
    qadamlar: QADAMLAR.map((q, k) => ({ ...q, holat: k < i || (tugadi && k === i) ? 'otdi' : k === i ? 'joriy' : 'kutilmoqda' })),
    alohida: YAKUNIY_ALOHIDA[d.yuk_holat] ?? null,
  };
}

export type JoyKorinish =
  | { tur: 'yangi'; lat: number; lng: number; daqiqa: number; vaqt: string }
  | { tur: 'eskirgan'; vaqt: string; daqiqa: number }
  | { tur: 'yoq' };

/**
 * Oxirgi ma'lum joy ko'rinishi. Yoshi server soniya_oldin dan (server soati; mijoz soati farqi ta'sir qilmaydi). Reys yetkazilgan/yopilgan bo'lsa jonli joy
 * ko'rsatilmaydi (faqat arxiv masofasi) — «yoq». Yoshi JOY_ESKIRISH_DAQ dan oshsa «eskirgan»: nuqta yo'q, faqat oxirgi signal vaqti.
 */
export function joyKorinish(d: Pick<EgaKuzat, 'joy' | 'bron'>, chegaraDaq = JOY_ESKIRISH_DAQ): JoyKorinish {
  const j = d.joy;
  if (!j || !d.bron || d.bron.qadam === 'yetkazdi' || j.arxivlandi) return { tur: 'yoq' };
  const daqiqa = Math.max(0, Math.floor((j.soniya_oldin ?? 0) / 60));
  if ((j.soniya_oldin ?? 0) > chegaraDaq * 60) return { tur: 'eskirgan', vaqt: j.vaqt, daqiqa };
  return { tur: 'yangi', lat: j.lat, lng: j.lng, daqiqa, vaqt: j.vaqt };
}

/** «HH:MM» Toshkent vaqti (UTC+5, yozgi vaqt yo'q). Noto'g'ri vaqt — «—». */
export function soatToshkent(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '—';
  const d = new Date(t + 5 * 3600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

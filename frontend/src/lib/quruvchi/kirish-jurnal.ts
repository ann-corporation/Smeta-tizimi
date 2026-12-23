/**
 * quruvchi/kirish-jurnal.ts — «Журнал входного контроля материалов» ko'rinishi: OMBOR KIRIMLARIDAN quriladi (yangi kiritish yo'q).
 * Kirim (sana, material, birlik, miqdor, yetkazuvchi, izoh) — omborda allaqachon bor; prorab qayta yozmaydi («bir marta kiritish»).
 * Sifat hujjati (sertifikat / pasport) va ko'rik natijasi kirish nazorati yozuvidan (20270212014200, 
azorat xaritasi: kirim id → yozuv) olinadi.
 * Xarita berilmasa (server funksiyasi hali yo'q) — «noma'lum»; xarita bor, lekin kirimga yozuv yo'q — «tekshirilmagan» (aniq holat).
 * Pul yo'q: narx/summa ustunlari o'qilmaydi.
 */
import { birlikBoyicha, kun10, matnMi, type BirlikJami } from './umumiy';
import type { NazoratYozuv } from './sifat';

export type KirimYozuv = {
  id: number; sana: string; nomi: string; birlik: string | null; hajm: number; yetkazuvchi: string | null; izoh: string | null; ombor: string | null;
};

export type KirishOgoh = 'yetkazuvchi_yoq' | 'birlik_yoq' | 'storno' | 'sertifikat_yoq' | 'sertifikat_muddati' | 'rad_karantin';
export const KIRISH_OGOH_NOMI: Record<KirishOgoh, string> = {
  yetkazuvchi_yoq: 'Yetkazuvchi yozilmagan',
  birlik_yoq: 'Birlik yozilmagan',
  storno: 'Storno (qaytarish) yozuvi',
  sertifikat_yoq: 'Sifat hujjati raqami yozilmagan',
  sertifikat_muddati: 'Sifat hujjati muddati tekshiruv kunida o‘tgan',
  rad_karantin: 'Rad etilgan — karantinda, ishga berilmaydi',
};
export type KirishNatija = 'nomalum' | 'tekshirilmagan' | 'qabul' | 'izohli' | 'rad' | 'qaytarildi';

export type KirishQator = KirimYozuv & {
  /** Jurnal tartib raqami (sana, keyin id bo'yicha). */
  tartib: number;
  /** Sifat hujjati raqami (kirish nazoratidan). Nazorat yozuvi yo'q yoki noma'lum — null. */
  sertifikat: string | null;
  natija: KirishNatija;
  /** Kirish nazorati yozuvi (bor bo'lsa). */
  nazorat: NazoratYozuv | null;
  ogoh: KirishOgoh[];
};

export type KirishJurnal = {
  qatorlar: KirishQator[];
  kunlar: Array<{ sana: string; soni: number }>;
  yetkazuvchilar: Array<{ nom: string; soni: number }>;
  jami: BirlikJami[];
  ogohSoni: number;
  /** Davr ichidagi, lekin sanasi noto'g'ri bo'lgani uchun tushirilgan yozuvlar soni. */
  tushirildi: number;
  /** Kirish nazorati bo'yicha son (xarita berilmasa — null: noma'lum). */
  nazoratSon: { tekshirilmagan: number; qabul: number; izohli: number; rad: number } | null;
};

export function kirishJurnali(royxat: readonly KirimYozuv[], dan: string, gacha: string, nazorat?: ReadonlyMap<number, NazoratYozuv> | null): KirishJurnal {
  let tushirildi = 0;
  const toza = royxat.filter((r) => {
    const s = kun10(r.sana);
    if (!s || !Number.isFinite(r.hajm)) { tushirildi += 1; return false; }
    return s >= dan && s <= gacha;
  });
  toza.sort((a, b) => a.sana.localeCompare(b.sana) || a.id - b.id);
  const qatorlar: KirishQator[] = toza.map((r, i) => {
    const ogoh: KirishOgoh[] = [];
    if (!matnMi(r.yetkazuvchi)) ogoh.push('yetkazuvchi_yoq');
    if (!matnMi(r.birlik)) ogoh.push('birlik_yoq');
    if (r.hajm < 0) ogoh.push('storno');
    const n = nazorat ? nazorat.get(r.id) ?? null : null;
    let natija: KirishNatija = 'nomalum';
    if (nazorat && r.hajm > 0) {
      if (!n) natija = 'tekshirilmagan';
      else {
        natija = n.holat === 'qaytarildi' ? 'qaytarildi' : n.natija;
        if (!matnMi(n.sertifikatRaqam)) ogoh.push('sertifikat_yoq');
        if (n.sertifikatAmalGacha && n.sertifikatAmalGacha < n.tekshiruvSana) ogoh.push('sertifikat_muddati');
        if (n.natija === 'rad' && n.holat === 'faol') ogoh.push('rad_karantin');
      }
    }
    return { ...r, sana: r.sana.slice(0, 10), tartib: i + 1, sertifikat: n?.sertifikatRaqam ?? null, natija, nazorat: n, ogoh };
  });
  const kun = new Map<string, number>();
  const yet = new Map<string, number>();
  for (const q of qatorlar) {
    kun.set(q.sana, (kun.get(q.sana) ?? 0) + 1);
    const n = matnMi(q.yetkazuvchi) ? q.yetkazuvchi.trim() : '';
    if (n) yet.set(n, (yet.get(n) ?? 0) + 1);
  }
  return {
    qatorlar,
    kunlar: [...kun.entries()].map(([sana, soni]) => ({ sana, soni })).sort((a, b) => a.sana.localeCompare(b.sana)),
    yetkazuvchilar: [...yet.entries()].map(([nom, soni]) => ({ nom, soni })).sort((a, b) => b.soni - a.soni || a.nom.localeCompare(b.nom, 'ru')),
    jami: birlikBoyicha(qatorlar),
    ogohSoni: qatorlar.filter((q) => q.ogoh.length > 0).length,
    tushirildi,
    nazoratSon: nazorat ? {
      tekshirilmagan: qatorlar.filter((q) => q.natija === 'tekshirilmagan').length,
      qabul: qatorlar.filter((q) => q.natija === 'qabul').length,
      izohli: qatorlar.filter((q) => q.natija === 'izohli').length,
      rad: qatorlar.filter((q) => q.natija === 'rad').length,
    } : null,
  };
}

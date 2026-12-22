/**
 * quruvchi/kirish-jurnal.ts — «Журнал входного контроля материалов» ko'rinishi: OMBOR KIRIMLARIDAN quriladi (yangi kiritish yo'q).
 * Kirim (sana, material, birlik, miqdor, yetkazuvchi, izoh) — omborda allaqachon bor; prorab qayta yozmaydi («bir marta kiritish»).
 * Sertifikat / pasport raqami va ko'rik natijasi tizimda HALI saqlanmaydi: ular «noma'lum» bo'lib qoladi — «mos» ham, «hujjat yo'q» ham
 * deyilmaydi (bu server ishi, docs/QURUVCHI_QAMROV.md paketlar ro'yxati). Pul yo'q: narx/summa ustunlari o'qilmaydi.
 */
import { birlikBoyicha, kun10, matnMi, type BirlikJami } from './umumiy';

export type KirimYozuv = {
  id: number; sana: string; nomi: string; birlik: string | null; hajm: number; yetkazuvchi: string | null; izoh: string | null; ombor: string | null;
};

export type KirishOgoh = 'yetkazuvchi_yoq' | 'birlik_yoq' | 'storno';
export const KIRISH_OGOH_NOMI: Record<KirishOgoh, string> = {
  yetkazuvchi_yoq: 'Yetkazuvchi yozilmagan',
  birlik_yoq: 'Birlik yozilmagan',
  storno: 'Storno (qaytarish) yozuvi',
};

export type KirishQator = KirimYozuv & {
  /** Jurnal tartib raqami (sana, keyin id bo'yicha). */
  tartib: number;
  /** Tizimda saqlanmaydi — har doim null (noma'lum). */
  sertifikat: null;
  natija: 'nomalum';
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
};

export function kirishJurnali(royxat: readonly KirimYozuv[], dan: string, gacha: string): KirishJurnal {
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
    return { ...r, sana: r.sana.slice(0, 10), tartib: i + 1, sertifikat: null, natija: 'nomalum', ogoh };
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
  };
}

/**
 * ish-jurnali/qoshimcha.ts — tizim bilmaydigan kunlik qo'shimchalar (ob-havo, sharoit, to'xtab qolish va sababi, izoh, kun tasdig'i).
 * Saqlash: brauzer qoralamasi (localStorage), obyekt bo'yicha. Sabab: kompaniya sozlamasi kalitlari serverda CHECK bilan yopiq
 * (faqat hujjat.imzo_tomonlari / hujjat.dizayn / f2.tasdiq_rejimi) va obyekt izohi jadvali yo'q — server saqlashi migratsiya talab qiladi.
 */
export type KunQoshimcha = { obHavo: string; harorat: string; sharoit: string; toxtash: string; toxtashSoat: number | null; izoh: string; tasdiq: boolean };
export type QoshimchaXarita = Record<string, KunQoshimcha>;
export type OmborLike = { getItem(k: string): string | null; setItem(k: string, v: string): void };

export const bushQoshimcha = (): KunQoshimcha => ({ obHavo: '', harorat: '', sharoit: '', toxtash: '', toxtashSoat: null, izoh: '', tasdiq: false });
const kalit = (kompaniyaId: number, obyektId: number) => `ish-jurnali:${kompaniyaId}:${obyektId}`;
const matn = (v: unknown) => (typeof v === 'string' ? v.slice(0, 2000) : '');

export function qoshimchaOl(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number): QoshimchaXarita {
  try {
    const x = JSON.parse(ombor?.getItem(kalit(kompaniyaId, obyektId)) || 'null');
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
    const out: QoshimchaXarita = {};
    for (const [s, v] of Object.entries(x as Record<string, Record<string, unknown>>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !v || typeof v !== 'object') continue;
      const soat = typeof v.toxtashSoat === 'number' && Number.isFinite(v.toxtashSoat) && v.toxtashSoat >= 0 ? v.toxtashSoat : null;
      out[s] = { obHavo: matn(v.obHavo), harorat: matn(v.harorat), sharoit: matn(v.sharoit), toxtash: matn(v.toxtash), toxtashSoat: soat, izoh: matn(v.izoh), tasdiq: v.tasdiq === true };
    }
    return out;
  } catch { return {}; }
}
export function qoshimchaYoz(ombor: OmborLike | null | undefined, kompaniyaId: number, obyektId: number, x: QoshimchaXarita): void {
  try { ombor?.setItem(kalit(kompaniyaId, obyektId), JSON.stringify(x)); } catch { /* xotira yopiq — faqat shu sessiya */ }
}

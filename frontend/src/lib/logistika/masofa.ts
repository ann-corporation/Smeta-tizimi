/**
 * Masofa va yo'l vaqtini YOZISH — yagona joy. Qoida: noma'lum yoki 0 masofa — null (ekranda «0 km» chiqmaydi);
 * to'g'ri chiziq bo'yicha masofa hech qachon yo'l masofasi sifatida ko'rsatilmaydi (tur majburiy).
 */
import { t } from '../../i18n/til';

export type MasofaTur = 'yol' | 'chiziq';

/** 1 km gacha — metr (50 m qadam); 10 km gacha — bir xona (vergul); undan katta — butun km. */
export function masofaSon(km: number | null | undefined): { son: string; birlik: 'm' | 'km' } | null {
  if (km == null || !Number.isFinite(km) || km <= 0) return null;
  if (km < 0.975) return { son: String(Math.max(50, Math.round((km * 1000) / 50) * 50)), birlik: 'm' };
  const yaxlit = Math.round(km * 10) / 10;
  return { son: yaxlit < 10 ? String(yaxlit).replace('.', ',') : String(Math.round(km)), birlik: 'km' };
}
export function masofaMatni(km: number | null | undefined, tur: MasofaTur): string | null {
  const s = masofaSon(km);
  if (!s) return null;
  const m = `${s.son} ${t(s.birlik)}`;
  return tur === 'yol' ? m : t('{n} (to‘g‘ri chiziq bo‘yicha)', { n: m });
}
/** Yo'l masofasi; `taxminiy` — server masofani yo'ldan emas, to'g'ri chiziqdan olgan bo'lsa «taxminan» bilan. */
export function yolMasofaMatni(km: number | null | undefined, taxminiy: boolean | undefined): string | null {
  const m = masofaMatni(km, 'yol');
  return m && taxminiy ? t('taxminan {n}', { n: m }) : m;
}
export function vaqtSoniyadan(soniya: number | null | undefined): string | null {
  if (soniya == null || !Number.isFinite(soniya) || soniya <= 0) return null;
  const daq = Math.max(1, Math.round(soniya / 60));
  return daq < 60 ? t('{n} daqiqa', { n: daq }) : t('{s} soat {n} daqiqa', { s: Math.floor(daq / 60), n: daq % 60 });
}

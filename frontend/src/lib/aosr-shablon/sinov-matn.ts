/**
 * sinov-matn.ts — sinov akti (tur = 'sinov', jadval t2_aosr_sinov, 20270212003000) parametrlarini АКТ shablonining
 * 1-bandiga (B31) yoziladigan rus tilidagi matnga aylantirish. Rasmiy hujjat — rus tilida.
 * Faqat bor qiymatlar yoziladi (null — qator tushiriladi, o'ylab topilmaydi).
 */
import { aosrSana } from '../aosr-export';

export type AosrSinovKirish = {
  sinov_turi?: string | null; r_ishchi?: number | string | null; r_sinov?: number | string | null; bosim_birlik?: string | null;
  ushlab_turish_daq?: number | string | null; bosim_tushishi?: number | string | null; manometr_no?: string | null;
  qiyoslash_muddati?: string | null; natija?: string | null;
};

/** t2_aosr_sinov.sinov_turi (7 tur) -> hujjatdagi nomi. */
export const SINOV_TURI_RU: Record<string, string> = {
  gidravlik: 'Гидравлическое испытание',
  pnevmatik: 'Пневматическое испытание',
  quvur_yuvish: 'Промывка (продувка) трубопроводов',
  kosa_suv_otkazmaslik: 'Испытание ёмкостного сооружения на водонепроницаемость',
  uskuna_alohida: 'Индивидуальное испытание оборудования',
  kompleks: 'Комплексное опробование',
  izolyatsiya_yerga_ulash: 'Измерение сопротивления изоляции и заземляющих устройств',
};
const NATIJA_RU: Record<string, string> = { ushladi: 'испытание выдержал', turmadi: 'испытание не выдержал' };
const BIRLIK_RU: Record<string, string> = { mpa: 'МПа', kpa: 'кПа', bar: 'бар', 'kgs/sm2': 'кгс/см²' };

const son = (v: number | string | null | undefined): string | null => {
  if (v == null || String(v).trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? String(n).replace('.', ',') : null;
};

/** Sinov parametrlari: har biri alohida qator. Hech biri bo'lmasa — bo'sh massiv. */
export function sinovQatorlari(s: AosrSinovKirish | null | undefined): string[] {
  if (!s) return [];
  const b = BIRLIK_RU[String(s.bosim_birlik ?? 'MPa').trim().toLowerCase()] ?? String(s.bosim_birlik ?? '').trim();
  const q: string[] = [];
  const tur = s.sinov_turi ? SINOV_TURI_RU[s.sinov_turi] ?? s.sinov_turi : null;
  if (tur) q.push(`Вид испытания: ${tur}`);
  const ri = son(s.r_ishchi); if (ri) q.push(`Рабочее давление Рраб = ${ri} ${b}`.trim());
  const rs = son(s.r_sinov); if (rs) q.push(`Испытательное давление Рисп = ${rs} ${b}`.trim());
  const ut = son(s.ushlab_turish_daq); if (ut) q.push(`Время выдержки под давлением: ${ut} мин`);
  const bt = son(s.bosim_tushishi); if (bt) q.push(`Падение давления: ${bt} ${b}`.trim());
  const mn = String(s.manometr_no ?? '').trim();
  const qm = /^\d{4}-\d{2}-\d{2}/.test(s.qiyoslash_muddati ?? '') ? aosrSana(s.qiyoslash_muddati) : null;
  if (mn || qm) q.push(['Манометр', mn ? `№ ${mn}` : null, qm ? `(поверка до ${qm})` : null].filter(Boolean).join(' '));
  const nt = s.natija ? NATIJA_RU[s.natija] : null;
  if (nt) q.push(`Результат: ${nt}`);
  return q;
}

/** 1-band matni: ish tavsifi + (sinov aktida) asos akt va sinov parametrlari. */
export function birinchiBand(k: { ishTavsifi?: string | null; tur?: string; sinov?: AosrSinovKirish | null; asosRaqam?: string | null }): string | null {
  const q = [String(k.ishTavsifi ?? '').trim()];
  if (k.tur === 'sinov') {
    const asos = String(k.asosRaqam ?? '').trim();
    if (asos) q.push(`Испытание к акту № ${asos}`);
    q.push(...sinovQatorlari(k.sinov));
  }
  const m = q.filter(Boolean).join('\n');
  return m || null;
}

/**
 * Obyekt ruxsatnomalari va kommunal texnik shartlar (TSh) reestri — sof mantiq (React yo'q). Server: /api/ruxsat (20270212004980).
 * Pul YO'Q. Hosila holat va kun hisobini bazadagi `holat_hosila`/`kun_qoldi` beradi; bu yerda faqat ko'rsatish xaritasi.
 */
export const RUXSAT_TURLARI = ['qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', 'boshqa_ruxsat'] as const;
/** Kengaytma (20270303164000): kodlar — hujjat katalogi (lib/hujjat-katalog/turlar.ts). Server `kengaytma` bermasa tanlovda ko'rinmaydi. */
export const RUXSAT_KATALOG_TURLARI = ['foydalanish_topshirish', 'yer_ajratish', 'shaharsozlik_hujjati', 'buzish_ruxsatnomasi', 'daraxt_kesish_ruxsati', 'yol_qazish_ruxsati', 'ekologiya_xulosa',
  'yong_xavfsizligi_xulosa', 'sanitariya_xulosa'] as const;
export const TSH_TURLARI = ['elektr_tsh', 'suv_tsh', 'gaz_tsh', 'kanal_tsh', 'issiqlik_tsh'] as const;
export type RuxsatTur = (typeof RUXSAT_TURLARI)[number] | (typeof RUXSAT_KATALOG_TURLARI)[number] | (typeof TSH_TURLARI)[number];
export type RuxsatHolat = 'tayyorlanmoqda' | 'ariza' | 'amalda' | 'rad' | 'bekor';
export type RuxsatHosila = RuxsatHolat | 'tugayapti' | 'muddati_otgan';

/** Kalit — o'zbek lotin matn (t() uchun); tarjima `i18n/lugat/qism/ruxsat.json` da. */
export const TUR_NOMI: Readonly<Record<RuxsatTur, string>> = {
  qurilish_ruxsat: 'Qurilish ruxsatnomasi', ekspertiza: 'Ekspertiza xulosasi', gasn_xabarnoma: 'GASN / nazorat xabarnomasi',
  qabul_dalolatnoma: 'Qabul komissiyasi dalolatnomasi', boshqa_ruxsat: 'Boshqa ruxsatnoma',
  elektr_tsh: 'Elektr TSh', suv_tsh: 'Suv TSh', gaz_tsh: 'Gaz TSh', kanal_tsh: 'Kanalizatsiya TSh', issiqlik_tsh: 'Issiqlik TSh',
  foydalanish_topshirish: 'Foydalanishga topshirish hujjati', yer_ajratish: 'Yer uchastkasi ajratish qarori', shaharsozlik_hujjati: 'Shaharsozlik hujjati (GPZU)', buzish_ruxsatnomasi: 'Buzish (demontaj) ruxsatnomasi',
  daraxt_kesish_ruxsati: 'Daraxt kesish / ko‘chirish ruxsati', yol_qazish_ruxsati: 'Yo‘l qazish / yopish ruxsati', ekologiya_xulosa: 'Ekologiya xulosasi', yong_xavfsizligi_xulosa: 'Yong‘in xavfsizligi xulosasi',
  sanitariya_xulosa: 'Sanitariya-epidemiologiya xulosasi',
};
/** Rasmiy (ruscha) nom — ijro hujjatlari reestri uchun. */
export const TUR_RU: Readonly<Record<RuxsatTur, string>> = {
  qurilish_ruxsat: 'Разрешение на строительство', ekspertiza: 'Заключение экспертизы', gasn_xabarnoma: 'Извещение органа строительного надзора', qabul_dalolatnoma: 'Акт приёмочной комиссии',
  boshqa_ruxsat: 'Разрешительный документ', elektr_tsh: 'Технические условия: электроснабжение', suv_tsh: 'Технические условия: водоснабжение', gaz_tsh: 'Технические условия: газоснабжение',
  kanal_tsh: 'Технические условия: канализация', issiqlik_tsh: 'Технические условия: теплоснабжение', foydalanish_topshirish: 'Документ о вводе в эксплуатацию', yer_ajratish: 'Решение о выделении земельного участка',
  shaharsozlik_hujjati: 'Градостроительный план (ГПЗУ)', buzish_ruxsatnomasi: 'Разрешение на снос', daraxt_kesish_ruxsati: 'Разрешение на вырубку / пересадку деревьев',
  yol_qazish_ruxsati: 'Ордер на земляные работы / перекрытие дороги', ekologiya_xulosa: 'Экологическое заключение', yong_xavfsizligi_xulosa: 'Заключение пожарной безопасности',
  sanitariya_xulosa: 'Санитарно-эпидемиологическое заключение',
};
export const HOLAT_NOMI: Readonly<Record<RuxsatHosila, string>> = {
  tayyorlanmoqda: 'Hujjat tayyorlanmoqda', ariza: 'Ariza berilgan', amalda: 'Amalda', rad: 'Rad etilgan', bekor: 'Bekor qilingan', tugayapti: 'Muddati tugayapti', muddati_otgan: 'Muddati o‘tgan',
};
/** Forma tanlovi (saqlanadigan holatlar; «tugayapti/o‘tgan» — hosila, saqlanmaydi). */
export const HOLAT_TANLOV: readonly RuxsatHolat[] = ['ariza', 'amalda', 'rad', 'bekor'];
/** Kengaytma bor bazada: ariza topshirilishidan oldingi bosqich ham. */
export const HOLAT_TANLOV_KENG: readonly RuxsatHolat[] = ['tayyorlanmoqda', ...HOLAT_TANLOV];

export type RuxsatQator = {
  id: number; obyekt_id: number; obyekt_nom: string | null; tur: RuxsatTur; guruh: 'ruxsat' | 'tsh';
  beruvchi_nom: string | null; raqam: string | null; /** Eski bazada maydon yo'q. */ ariza_sana?: string | null; sana: string | null; muddat: string | null;
  holat: RuxsatHolat; holat_hosila: RuxsatHosila; kun_qoldi: number | null;
  masul_id: number | null; masul_nom: string | null; fayl_id: number | null; fayl_nom: string | null; izoh: string | null;
};
export type RuxsatRoyxat = { ok: true; qatorlar: RuxsatQator[]; tahrir: boolean; /** Ariza bosqichi va katalog turlari bazada bor. */ kengaytma?: number };

/** Ikki guruhga ajratadi (tartib serverdan: muddat o'sish, muddatsiz oxirida). */
export function guruhlash(qatorlar: readonly RuxsatQator[]): { ruxsat: RuxsatQator[]; tsh: RuxsatQator[] } {
  return { ruxsat: qatorlar.filter((q) => q.guruh === 'ruxsat'), tsh: qatorlar.filter((q) => q.guruh === 'tsh') };
}

/** Ko'rsatish tonlari: muddati o'tgan — xavf, tugayapti — ogohlantirish, qolgani — neytral. */
export function holatTon(h: RuxsatHosila): 'xavf' | 'ogoh' | 'normal' {
  return h === 'muddati_otgan' || h === 'rad' ? 'xavf' : h === 'tugayapti' ? 'ogoh' : 'normal';
}

/** Muddat qatori uchun kalit + o'rinbosar: `kun_qoldi` bazadan; null — muddatsiz. */
export function muddatBelgisi(q: Pick<RuxsatQator, 'muddat' | 'holat' | 'kun_qoldi' | 'holat_hosila'>): { kalit: string; n?: number } | null {
  if (!q.muddat || q.holat !== 'amalda') return null;
  if (q.holat_hosila === 'muddati_otgan') return { kalit: 'Muddati o‘tgan' };
  if (q.kun_qoldi == null) return null;
  return q.kun_qoldi === 0 ? { kalit: 'Muddat bugun tugaydi' } : { kalit: '{n} kun qoldi', n: q.kun_qoldi };
}

/** Forma qiymatlaridan POST tanasi (bo'sh qatorlar null; sana YYYY-MM-DD). `masul`/`fayl` — son yoki bo'sh. */
export type RuxsatForma = { tur: RuxsatTur; beruvchi_nom: string; raqam: string; ariza_sana: string; sana: string; muddat: string; holat: RuxsatHolat; masul_id: string; fayl_id: number | null; izoh: string };
export function formaTekshir(f: RuxsatForma): string | null {
  if (f.beruvchi_nom.trim() !== '' && f.beruvchi_nom.trim().length < 2) return 'Beruvchi nomi juda qisqa';
  if (f.sana && f.muddat && f.muddat < f.sana) return 'Muddat sanadan oldin bo‘lmasin';
  if (f.sana && f.ariza_sana && f.ariza_sana > f.sana) return 'Ariza sanasi berilgan sanadan keyin bo‘lmasin';
  return null;
}
export const bosForma = (tur: RuxsatTur): RuxsatForma => ({ tur, beruvchi_nom: '', raqam: '', ariza_sana: '', sana: '', muddat: '', holat: 'amalda', masul_id: '', fayl_id: null, izoh: '' });
export const formadan = (q: RuxsatQator): RuxsatForma => ({
  tur: q.tur, beruvchi_nom: q.beruvchi_nom ?? '', raqam: q.raqam ?? '', ariza_sana: q.ariza_sana ?? '', sana: q.sana ?? '', muddat: q.muddat ?? '', holat: q.holat,
  masul_id: q.masul_id == null ? '' : String(q.masul_id), fayl_id: q.fayl_id, izoh: q.izoh ?? '',
});

/* ───── Nima yetishmaydi ───── */
export type RuxsatKam = 'raqam' | 'sana' | 'fayl';
export const KAM_NOMI: Readonly<Record<RuxsatKam, string>> = { raqam: 'raqam yozilmagan', sana: 'berilgan sana yozilmagan', fayl: 'fayl yo‘q' };
/** Berilgan (amaldagi) yozuvda bo'sh qolgan rekvizitlar. Boshqa holatda bular hali bo'lmasligi tabiiy — bo'sh ro'yxat. */
export const ruxsatKamlari = (q: Pick<RuxsatQator, 'holat' | 'raqam' | 'sana' | 'fayl_id'>): RuxsatKam[] =>
  q.holat !== 'amalda' ? [] : [...(q.raqam ? [] : ['raqam' as const]), ...(q.sana ? [] : ['sana' as const]), ...(q.fayl_id != null ? [] : ['fayl' as const])];
/** Ish boshlash va topshirish hujjatlari: reestrda birorta yozuvi yo'q turlari. Bu qonuniy talab ro'yxati EMAS — faqat «yozuv kiritilmagan». */
export function yozuvsizTurlar(qatorlar: readonly Pick<RuxsatQator, 'tur' | 'holat'>[], keng: boolean): RuxsatTur[] {
  const bor = new Set(qatorlar.filter((q) => q.holat !== 'bekor').map((q) => q.tur));
  return (['qurilish_ruxsat', 'ekspertiza', 'gasn_xabarnoma', 'qabul_dalolatnoma', ...(keng ? ['foydalanish_topshirish' as const] : [])] as RuxsatTur[]).filter((x) => !bor.has(x));
}

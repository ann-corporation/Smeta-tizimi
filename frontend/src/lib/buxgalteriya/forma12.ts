/**
 * Moliyaviy hisobot shakllari: «Forma № 1» (buxgalteriya balansi, Бухгалтерский баланс) va «Forma № 2» (moliyaviy natijalar to'g'risidagi hisobot,
 * Отчёт о финансовых результатах) — NSBU № 21 asosida, FAQAT t2_bux provodkalar jurnalidan (t2_bux_hisobot_v1).
 * DIQQAT: bu qurilish «F-2» (bajarilgan ishlar akti) va «F-3» (sotuv) EMAS — ular bilan hech qanday aloqasi yo'q; nomlar doim «Forma № 1/№ 2».
 * RASMIY QATOR KODLARI (NSBU 010/020/…) — T: bosh buxgalter rasmiy shakl bilan tasdiqlamaguncha taxminiy; hisobot ichki kodlari (A1…/R1…) o'zgarmaydi.
 */
import { t } from '../../i18n/til';

export type FormaTuri = 'balans' | 'foyda_zarar';

export function formaRaqami(tur: FormaTuri): 1 | 2 { return tur === 'balans' ? 1 : 2; }

/** Standart ichki qator kodi -> rasmiy qator kodi. T (tekshirilsin): bosh buxgalter tasdig'i kerak. Ro'yxatda yo'q kod (kompaniyaning o'z qatori) -> null (noma'lum, "0" emas). */
export const RASMIY_KOD: Record<FormaTuri, Readonly<Record<string, string>>> = {
  balans: {
    A1: '012', A2: '050', A3: '100', A4: '120', A5: '210', A6: '320', A_JAMI: '400',
    P1: '600', P2: '640', P3: '680', P4: '690', P5: '710', P6: '410', P7: '470', P8: '480', P_JAMI: '770',
  },
  foyda_zarar: { R1: '010', R2: '020', R3: '030', R4: '050', R5: '060', R6: '090', R7: '180', R8: '190' },
};

export function rasmiyKod(forma: FormaTuri, kod: string): string | null { return RASMIY_KOD[forma][kod] ?? null; }

export type TahrirQator = { kod: string; tartib: number; nom_uz: string; nom_ru: string; tur: 'hisob' | 'jami'; hisoblar: string[]; jami_kodlar: string[]; ishora: 1 | -1 };

const KOD_RE = /^[A-Z0-9_]{1,20}$/;
const HISOB_RE = /^[0-9]{4}$/;
/** t2_bux_hisobot_saqla_v1 chegarasi (kod ≤100 qator). */
export const MAX_QATOR = 100;

/** «2010, 2510;4010» -> ['2010','2510','4010'] (bo'sh/takror olib tashlanadi). */
export function royxatniAjrat(s: string): string[] {
  const out: string[] = [];
  for (const x of s.split(/[\s,;]+/)) { const v = x.trim(); if (v && !out.includes(v)) out.push(v); }
  return out;
}

/** Saqlashdan oldin mijoz tekshiruvi (RPC bilan bir xil qoidalar + jami qatori faqat OLDINGI qatorlarga tayanadi). Xato matnlari t() orqali. */
export function tahrirniTekshir(qatorlar: ReadonlyArray<TahrirQator>): string[] {
  const xato: string[] = [];
  if (qatorlar.length > MAX_QATOR) xato.push(t('Qatorlar soni {n} dan oshmasin', { n: MAX_QATOR }));
  const korilgan = new Set<string>();
  for (const q of qatorlar) {
    if (!KOD_RE.test(q.kod)) { xato.push(t('Qator kodi noto‘g‘ri: {kod} (A–Z, 0–9, _; ≤20 belgi)', { kod: q.kod || '—' })); continue; }
    if (korilgan.has(q.kod)) xato.push(t('Qator kodi takrorlangan: {kod}', { kod: q.kod }));
    if (q.tur === 'hisob') {
      if (q.hisoblar.length === 0) xato.push(t('{kod}: hisob ko‘rsatilmagan', { kod: q.kod }));
      for (const h of q.hisoblar) if (!HISOB_RE.test(h)) xato.push(t('{kod}: hisob kodi 4 xonali bo‘lsin ({h})', { kod: q.kod, h }));
    } else {
      if (q.jami_kodlar.length === 0) xato.push(t('{kod}: jami qatori uchun qatorlar ko‘rsatilmagan', { kod: q.kod }));
      for (const j of q.jami_kodlar) if (!korilgan.has(j)) xato.push(t('{kod}: jami qatori «{j}» qatoriga tayanadi, u yuqorida bo‘lishi kerak', { kod: q.kod, j }));
    }
    korilgan.add(q.kod);
  }
  return xato;
}

/** Tartib 10, 20, … qayta nomerlanadi (jadval tartibi = hisobot tartibi); RPC (p_qatorlar) formati. */
export function rpcQatorlar(qatorlar: ReadonlyArray<TahrirQator>): Array<Record<string, unknown>> {
  return qatorlar.map((q, i) => ({
    kod: q.kod, tartib: (i + 1) * 10, nom_uz: q.nom_uz.trim() || q.kod, nom_ru: q.nom_ru.trim() || q.kod, tur: q.tur,
    hisoblar: q.tur === 'hisob' ? q.hisoblar : [], jami_kodlar: q.tur === 'jami' ? q.jami_kodlar : [], ishora: q.ishora,
  }));
}

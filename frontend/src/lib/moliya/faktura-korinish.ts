/**
 * Yetkazib beruvchi fakturalari: ro'yxat xulosasi va kiritish shakli (qo'lda ham, AI o'qiganidan ham bitta shakl).
 * Noma'lum summa — null (0 emas): jami tasmada shtrix bo'lib turadi. Yangi pul formulasi yo'q.
 */
import { t } from '../../i18n/til';
import type { T2Faktura } from '../../api/supabase';
import { yigindi2 } from '../hisob-yadro';
import { summaOqi } from '../tolov-forma';
import type { Son, UlushModel } from '../vizual/turlar';

export const fakturaSummasi = (f: Pick<T2Faktura, 'summa'>): Son => { const x = Number(f.summa); return f.summa == null || !Number.isFinite(x) || x === 0 ? null : x; };
const qabulmi = (f: T2Faktura) => f.holat === 'tasdiqlangan';
const yig = (xs: readonly T2Faktura[]) => yigindi2(xs.map((f) => fakturaSummasi(f) ?? 0));

export type FakturaKorinish = { bosh: string; rasm: UlushModel; kutmoqda: T2Faktura[]; tovarsiz: T2Faktura[]; qabul: T2Faktura[]; bekor: number };
export function fakturaKorinishi(qatorlar: readonly T2Faktura[]): FakturaKorinish {
  const tirik = qatorlar.filter((f) => f.holat !== 'bekor_qilingan');
  /* Tovari yozilmagan (masalan xizmat) fakturani omborga qabul qilib bo'lmaydi: u «kirmagan» deb sanalmaydi. */
  const ochiq = tirik.filter((f) => !qabulmi(f)), kutmoqda = ochiq.filter((f) => f.items?.length), tovarsiz = ochiq.filter((f) => !f.items?.length), qabul = tirik.filter(qabulmi);
  const bosh = tirik.length === 0 ? t('Hali faktura kiritilmagan')
    : kutmoqda.length === 0 ? t('Omborga qabul qilinmagan tovar yo‘q')
    : t('{n} ta faktura bo‘yicha tovar hali omborga kirmagan', { n: kutmoqda.length });
  return { bosh, kutmoqda, tovarsiz, qabul, bekor: qatorlar.length - tirik.length, rasm: {
    tur: 'ulush', nom: t('Fakturalar summasi'), nomalumBor: tirik.some((f) => fakturaSummasi(f) == null),
    qismlar: [{ id: 'kutmoqda', nom: t('Omborga kirmagan'), qiymat: yig(kutmoqda), rang: 'b' }, { id: 'qabul', nom: t('Qabul qilingan'), qiymat: yig(qabul), rang: 'yaxshi' }, ...(tovarsiz.length ? [{ id: 'tovarsiz', nom: t('Tovarlari yozilmagan'), qiymat: yig(tovarsiz), rang: 'neytral' as const }] : [])],
  } };
}

export type TovarShakl = { nomi: string; birligi: string; miqdori: string; narxi: string; summa: Son };
export type FakturaShakl = { raqam: string; sana: string; kontragent: string; inn: string; summa: string; items: TovarShakl[] };
export const bosTovar = (): TovarShakl => ({ nomi: '', birligi: '', miqdori: '', narxi: '', summa: null });
export const bosFaktura = (bugun: string): FakturaShakl => ({ raqam: '', sana: bugun, kontragent: '', inn: '', summa: '', items: [] });

/** «24.12.2026» yoki ISO -> 'YYYY-MM-DD'; tushunarsiz bo'lsa bo'sh (bugungi sana o'ylab topilmaydi). */
export function sanaOqi(x: unknown): string {
  const s = String(x ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (iso) return iso[0];
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
const matn = (v: unknown) => (v == null ? '' : String(v).trim());
const sonMatn = (v: unknown) => (v == null || v === '' || !Number.isFinite(Number(v)) ? '' : String(Number(v)));

type AiQator = { fakturaRaqami?: unknown; kelganSana?: unknown; postavshikInn?: unknown; nomi?: unknown; birligi?: unknown; miqdori?: unknown; narxi?: unknown; jamiNdsBilan?: unknown };
/** AI o'qigani shaklga tushadi. Bitta qatorning ham summasi o'qilmagan bo'lsa, jami bo'sh qoladi: odam hujjatdan yozadi. */
export function aidanShakl(items: readonly AiQator[], yetkazuvchi: unknown): FakturaShakl {
  const summalar = items.map((x) => (sonMatn(x.jamiNdsBilan) === '' ? null : Number(x.jamiNdsBilan)));
  const toliq = summalar.length > 0 && summalar.every((x) => x != null && x !== 0);
  const b = items[0];
  return {
    raqam: matn(b?.fakturaRaqami), sana: sanaOqi(b?.kelganSana), kontragent: matn(yetkazuvchi), inn: matn(b?.postavshikInn).replace(/\D/g, ''),
    summa: toliq ? String(yigindi2(summalar as number[])) : '',
    items: items.map((x, i) => ({ nomi: matn(x.nomi), birligi: matn(x.birligi), miqdori: sonMatn(x.miqdori), narxi: sonMatn(x.narxi), summa: summalar[i] })),
  };
}

export type FakturaXato = { joy: 'kontragent' | 'inn' | 'raqam' | 'sana' | 'summa' | 'items' | 'takror'; matn: string };
export function fakturaTekshir(s: FakturaShakl, mavjud: readonly T2Faktura[]): FakturaXato[] {
  const x: FakturaXato[] = [];
  if (!s.kontragent.trim()) x.push({ joy: 'kontragent', matn: t('Yetkazib beruvchi nomini yozing') });
  if (!/^(\d{9}|\d{14})$/.test(s.inn)) x.push({ joy: 'inn', matn: t('STIR 9 raqam (jismoniy shaxs JSHSHIR — 14 raqam)') });
  if (!s.raqam.trim()) x.push({ joy: 'raqam', matn: t('Faktura raqamini yozing') });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.sana)) x.push({ joy: 'sana', matn: t('Sanani tanlang') });
  const n = summaOqi(s.summa);
  if (n == null || n <= 0) x.push({ joy: 'summa', matn: t('Summani hujjatdagidek yozing') });
  if (s.items.some((i) => !i.nomi.trim() || !i.birligi.trim() || !((summaOqi(i.miqdori) ?? 0) > 0))) x.push({ joy: 'items', matn: t('Har tovarda nom, birlik va miqdor bo‘lsin') });
  if (mavjud.some((f) => f.holat !== 'bekor_qilingan' && String(f.inn).trim() === s.inn && String(f.raqam).trim().toLowerCase() === s.raqam.trim().toLowerCase()))
    x.push({ joy: 'takror', matn: t('Bu yetkazib beruvchining shu raqamli fakturasi allaqachon kiritilgan') });
  return x;
}

export function fakturaYuki(s: FakturaShakl, kompaniyaId: number, operationId: string): T2Faktura {
  return { kompaniya_id: kompaniyaId, raqam: s.raqam.trim(), sana: s.sana, kontragent: s.kontragent.trim(), inn: s.inn, summa: summaOqi(s.summa) as number, holat: 'yangi', operation_id: operationId,
    items: s.items.map((i) => ({ nomi: i.nomi.trim(), birligi: i.birligi.trim(), miqdori: summaOqi(i.miqdori), narxi: summaOqi(i.narxi), summa: i.summa })) };
}

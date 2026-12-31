/** Pretenziya ekranlari uchun umumiy: uslub, xato matnlari, dalil qatori matni. */
import type { ReactNode } from 'react';
import { t } from '../../i18n/til';
import { sanaKorinish } from '../../lib/shartnoma-hujjat-korinish';
import { JAVOBGAR_NOMI, PROSTOY_SABAB_NOMI } from '../../lib/quruvchi/maydon';
import type { DalilMalumot, DalilTur } from '../../lib/pretenziya/model';

export const kirish = 'fz-input min-h-[44px] w-full text-[13px]';
export const matnKirish = 'fz-input w-full py-2 text-[13px]';
export const yorliq = 'flex min-w-0 flex-col gap-1 text-[12px] text-text-dim';
export const tugma = 'fz-btn min-h-[44px]';

export function Maydon({ nom, children, keng = false }: { nom: string; children: ReactNode; keng?: boolean }) {
  return <label className={`${yorliq} ${keng ? 'sm:col-span-2' : ''}`}>{nom}{children}</label>;
}

const XATO: ReadonlyArray<readonly [RegExp, () => string]> = [
  [/STALE_VERSION/, () => t('Pretenziya shu orada o‘zgargan. Yangilandi: tekshirib, qayta saqlang.')],
  [/FUNKSIYA_YOQ/, () => t('Pretenziyalar reestri serverda hali yoqilmagan.')],
  [/DALIL_DOIRA_YOQ/, () => t('Dalil sizga biriktirilmagan obyektniki.')],
  [/DOIRA_YOQ/, () => t('Bu obyekt sizga biriktirilmagan.')],
  [/DALIL_RUXSAT_YOQ/, () => t('Bu turdagi dalilni biriktirishga ruxsat yo‘q.')],
  [/PERMISSION_DENIED|42501|\b403\b/, () => t('Bu amal uchun ruxsat yo‘q.')],
  [/MAVZU_KERAK/, () => t('Pretenziya mavzusini tanlang.')],
  [/TOMON_KERAK|TOMON_NOT_FOUND|TOMON_OZIMIZ/, () => t('Qarshi tomonni shartnoma tomonlaridan tanlang.')],
  [/MATN_KERAK/, () => t('Pretenziya matnini yozing.')],
  [/MATN_UZUN/, () => t('Matn juda uzun.')],
  [/SANA_KERAK/, () => t('Sanani kiriting.')],
  [/SANA_KELAJAKDA/, () => t('Sana kelajakda bo‘lishi mumkin emas.')],
  [/MUDDAT_SANADAN_OLDIN/, () => t('Javob muddati pretenziya sanasidan oldin.')],
  [/JAVOB_SANADAN_OLDIN/, () => t('Javob sanasi pretenziya sanasidan oldin.')],
  [/NATIJA_KERAK/, () => t('Javob natijasini tanlang.')],
  [/SABAB_KERAK/, () => t('Sababini yozing (kamida 3 belgi).')],
  [/ASOS_KERAK/, () => t('Summa asosini yozing (shartnoma bandi, akt yoki hujjat).')],
  [/SUMMA_NOTOGRI/, () => t('Summani musbat son bilan yozing.')],
  [/QABUL_TALABDAN_KOP/, () => t('Tan olingan summa talab summasidan ko‘p bo‘lishi mumkin emas.')],
  [/QABUL_JAVOBSIZ/, () => t('Tan olingan summa javob «to‘liq» yoki «qisman» bo‘lgandagina yoziladi.')],
  [/QABUL_SUMMA_BOR/, () => t('Avval tan olingan summani olib tashlash kerak (moliya huquqi bor xodim).')],
  [/OBYEKT_SHARTNOMADA_EMAS/, () => t('Obyekt bu shartnomaga bog‘lanmagan.')],
  [/DALIL_BOR/, () => t('Dalil biriktirilgan: obyektni almashtirishdan oldin dalillarni oling.')],
  [/DALIL_(TOPILMADI|NOTOGRI)/, () => t('Dalil topilmadi yoki bu shartnomaga tegishli emas.')],
  [/HUJJAT_NOT_FOUND/, () => t('Hujjat shartnomaga biriktirilmagan.')],
  [/MASUL_AZO_EMAS/, () => t('Mas’ul kompaniya a’zosi emas.')],
  [/HOLAT_(YOPIQ|MOS_EMAS)/, () => t('Pretenziyaning hozirgi holatida bu amal bajarilmaydi.')],
  [/SHARTNOMA_BEKOR/, () => t('Shartnoma bekor qilingan: unga yangi pretenziya yozilmaydi.')],
  [/SHARTNOMA_NOT_FOUND/, () => t('Shartnoma topilmadi yoki bekor qilingan.')],
  [/PRETENZIYA_NOT_FOUND/, () => t('Pretenziya topilmadi.')],
];
export function xatoMatni(r: { code?: string; error?: string } | null): string {
  const k = `${r?.code ?? ''} ${r?.error ?? ''}`;
  return XATO.find(([re]) => re.test(k))?.[1]() ?? (r?.error || t('Amal bajarilmadi. Qayta urinib ko‘ring.'));
}

const son = (x: number) => String(x).replace('.', ',');
/** Dalilning bir qatorli matni (pulsiz). Manba yozuvi topilmasa — shunday deyiladi. */
export function dalilMatni(tur: DalilTur, m: DalilMalumot | null): string {
  if (!m) return t('yozuv topilmadi');
  if (m.yopiq) return t('boshqa obyekt');
  const q: Array<string | null> = tur === 'prostoy' ? [m.sana && sanaKorinish(m.sana), m.soat == null ? null : t('{soat} soat', { soat: son(m.soat) }), m.sabab && t(PROSTOY_SABAB_NOMI[m.sabab] ?? m.sabab), m.javobgar && t(JAVOBGAR_NOMI[m.javobgar] ?? m.javobgar), m.obyekt]
    : tur === 'akt' || tur === 'sub_akt' ? [`№ ${m.raqam ?? '—'}`, m.oy && m.oy.slice(0, 7), m.obyekt]
      : tur === 'murojaat' ? [m.turi, m.sarlavha, m.sana && sanaKorinish(m.sana), m.obyekt]
        : tur === 'foto' ? [m.sana && sanaKorinish(m.sana), m.razdel, m.izoh, m.obyekt] : [m.fayl, m.sana && sanaKorinish(m.sana)];
  return q.filter(Boolean).join(' · ');
}

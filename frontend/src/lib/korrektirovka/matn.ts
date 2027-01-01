/**
 * Korrektirovka va F-2 chegara ogohlantirishlarining matni (sof funksiyalar; pul hisobi yo'q — raqamlar serverdan).
 * SHARTNOMA: hech qachon «chegara oshdi» deb hukm qilinmaydi. QURAI ga faqat oxirgi kelishuv kiritilgan bo'lishi mumkin, shuning uchun
 * qaysi qism olingani, qaysisi olinmagani va yetishmaganini kiritish yo'li aytiladi.
 */
import { t as joriyTil } from '../../i18n/til';
import type { F2Ogoh, F2OgohJavob, KorrektirovkaHolat, KorrektirovkaTur, SababTur, ShartnomaQism } from '../../api/t2-korrektirovka';

/** Tarjimon: saytda joriy til, serverda (Telegram, ilova) so'rovchining tili. Matn uchala joyda shu fayldan chiqadi. */
export type Tarjimon = (kalit: string, p?: Record<string, string | number>) => string;
const t: Tarjimon = joriyTil;

export const TUR_NOMI = (x: KorrektirovkaTur): string => ({
  qoshimcha: t('Smetada yo‘q ish'), zamena: t('Almashtirilgan ish'), oshgan: t('Hajmi oshgan ish'), kamaygan: t('Bajarilmagan ish'), yozma: t('Hali smetaga kiritilmagan'),
})[x];
export const HOLAT_NOMI = (x: KorrektirovkaHolat): string => ({ qoralama: t('Tuzilmoqda'), kelishuvda: t('Kelishuvda'), kelishildi: t('Kelishildi'), bekor: t('Bekor qilingan') })[x];
export const SABABLAR: readonly SababTur[] = ['smetada_yoq', 'loyihada_yoq', 'loyiha_ozgardi', 'buyurtmachi_talabi', 'joy_sharoiti', 'hajm_xatosi', 'boshqa'];
export const SABAB_NOMI = (x: SababTur): string => ({
  smetada_yoq: t('Loyihada bor, smetada yo‘q'), loyihada_yoq: t('Loyihada ham, smetada ham yo‘q'), loyiha_ozgardi: t('Loyiha o‘zgardi'), buyurtmachi_talabi: t('Buyurtmachi talabi'),
  joy_sharoiti: t('Joydagi sharoit'), hajm_xatosi: t('Smeta hajmida xato'), boshqa: t('Boshqa sabab'),
})[x];
/** Rasmiy hujjatdagi (ruscha) nomlari. */
export const SABAB_RU: Readonly<Record<SababTur, string>> = {
  smetada_yoq: 'предусмотрено проектом, не учтено сметой', loyihada_yoq: 'не предусмотрено проектом и сметой', loyiha_ozgardi: 'изменение проекта', buyurtmachi_talabi: 'требование заказчика',
  joy_sharoiti: 'условия площадки', hajm_xatosi: 'ошибка объёма в смете', boshqa: 'прочее',
};
export const TUR_RU: Readonly<Record<KorrektirovkaTur, string>> = {
  qoshimcha: 'Дополнительные работы', zamena: 'Замена работ и материалов', oshgan: 'Увеличение объёмов', kamaygan: 'Исключаемые работы', yozma: 'Дополнительные работы (не внесены в смету)',
};

export const pulMatn = (x: number | string | null | undefined): string => { const n = x == null || x === '' ? NaN : Number(x); return Number.isFinite(n) ? Math.round(n).toLocaleString('ru-RU') : '—'; };
export const kunMatn = (s: string | null | undefined): string => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('.') : '—');
const son = (x: unknown): number | null => { if (x == null || x === '') return null; const n = Number(x); return Number.isFinite(n) ? n : null; };

/** «Qo‘shimcha kelishuv № 2 (15.06.2026): 156 000 000 so‘m». */
export function qismMatni(q: ShartnomaQism, t: Tarjimon = joriyTil): string {
  const nom = q.tur === 'ds' ? t('Qo‘shimcha kelishuv') : t('Shartnoma');
  const summa = son(q.jami_nds_bilan) == null ? t('summa kiritilmagan') : t('{s} so‘m', { s: pulMatn(q.jami_nds_bilan) });
  return `${nom} № ${q.raqam ?? '—'} (${kunMatn(q.sana)}): ${summa}${q.izoh ? `. ${t('Izohda')}: ${q.izoh.slice(0, 240)}` : ''}`;
}
/** Nega bu qism qo'shilmagani. */
export function qismSababi(q: ShartnomaQism, t: Tarjimon = joriyTil): string {
  if (q.olindi) return t('hisobga olindi');
  if (son(q.jami_nds_bilan) == null) return t('summasi yo‘q');
  if (q.tur === 'boshqa_shartnoma' || (q.tur === 'ds' && q.joriy)) return q.mos ? t('boshqa shartnoma, qo‘shilmadi') : t('buyurtmachi shartnomasi emas, qo‘shilmadi');
  return t('keyingi kelishuv summasi bilan almashgan');
}
export const manbaMatni = (m: { fayl?: string | null; hujjat?: string | null; varaq?: string | null; katak?: string | null } | null | undefined): string | null => {
  const x = [m?.fayl ?? m?.hujjat, m?.varaq, m?.katak].filter((v): v is string => typeof v === 'string' && !!v.trim());
  return x.length ? x.join(', ') : null;
};

export type OgohMatni = { kod: F2Ogoh['kod']; sarlavha: string; matn: string; manba: string | null; qadam: string; qismlar?: ShartnomaQism[] };

export function ogohMatni(o: F2Ogoh, t: Tarjimon = joriyTil): OgohMatni {
  if (o.kod === 'SHARTNOMA_SUMMASI') {
    const boshqa = son(o.boshqa_nds_bilan) ?? 0; const kiritilgan = son(o.kiritilgan_qqs_bilan) ?? 0; const f2 = son(o.f2_jami_qqs_bilan) ?? 0;
    const sigadi = o.boshqa_soni > 0 && boshqa > 0 && f2 <= kiritilgan + boshqa;
    return {
      kod: o.kod, qismlar: o.qismlar ?? [],
      sarlavha: t('F-2 jami QURAI ga kiritilgan shartnoma summasidan ko‘p'),
      matn: t('Shu F-2 bilan jami {f} so‘m, kiritilgan summa {k} so‘m, farq {d} so‘m (QQS bilan).', { f: pulMatn(f2), k: pulMatn(kiritilgan), d: pulMatn(o.farq_qqs_bilan) })
        + (o.obyekt_soni > 1 ? ' ' + t('Shartnomaning {n} ta obyekti birga hisoblandi.', { n: String(o.obyekt_soni) }) : ''),
      manba: null,
      qadam: sigadi ? t('Obyektning boshqa shartnomalari ({s} so‘m) shu ish uchun bo‘lsa, birgalikda yetadi. Buni shartnomalar bo‘yicha tekshiring.', { s: pulMatn(boshqa) })
        : t('Shartnomaning boshqa qismi (oldingi yil shartnomasi yoki kelishuvi) QURAI ga kiritilmagan bo‘lishi mumkin. Bo‘lsa, uni kiriting.'),
    };
  }
  const bolim = 'bolim' in o ? (o.bolim ?? '—') : '';
  if (o.kod === 'BOLIM_USTAMA') return {
    kod: o.kod, sarlavha: t('«{b}» bo‘limida ustama hisoblangan', { b: bolim }),
    matn: (o.turi === 'svod' ? t('Ekspertiza svodida bu bo‘lim summasi yakuniy, ustama qo‘shilmaydi.') : t('Bu bo‘lim ustamasiz deb belgilangan.'))
      + ' ' + t('Shu F-2 da esa {u} so‘m ustama bor (QQS siz): {a} so‘m o‘rniga {b} so‘m.', { u: pulMatn(o.ustama), a: pulMatn(o.ustamasiz), b: pulMatn(o.ustamali) }),
    manba: manbaMatni(o.manba), qadam: t('Imzolashdan oldin bo‘lim summasini ekspertiza xulosasi bilan solishtiring.'),
  };
  if (o.kod === 'BOLIM_EKSPERTIZA') return {
    kod: o.kod, sarlavha: t('«{b}» bo‘limi ekspertiza summasidan ko‘p', { b: bolim }),
    matn: t('Shu F-2 bilan bo‘lim jami {f} so‘m, ekspertiza svodida {k} so‘m, farq {d} so‘m (QQS bilan).', { f: pulMatn(o.f2_jami_qqs_bilan), k: pulMatn(o.chegara_qqs_bilan), d: pulMatn(o.farq_qqs_bilan) }),
    manba: manbaMatni(o.manba), qadam: t('Ortgan qismi uchun korrektirovka va yangi ekspertiza xulosasi kerakligini tekshiring.'),
  };
  if (o.kod === 'BOLIM_OLDINGI_F2') return {
    kod: o.kod, sarlavha: t('«{b}» bo‘limi belgilanishidan oldin tasdiqlangan F-2 bor', { b: bolim }),
    matn: t('F-2 № {r}. Ular tasdiqlanganda bo‘lim hali ustamasiz deb belgilanmagan edi, imzolangan qog‘ozdagi summa QURAI hisobidan farq qilishi mumkin.', { r: o.aktlar.map((a) => `${a.raqam ?? a.akt_id}${a.oy ? ` (${a.oy.slice(0, 7)})` : ''}`).join(', ') }),
    manba: null, qadam: t('Bo‘lim qoldig‘ini imzolangan F-2 qog‘ozlari bilan solishtiring.'),
  };
  const yangi = o.yangi_soni > 0 ? t('{n} ta ish smetada yo‘q', { n: String(o.yangi_soni) }) + (son(o.yangi_qqs_bilan) != null ? ` (${t('{s} so‘m, QQS bilan', { s: pulMatn(o.yangi_qqs_bilan) })})` : '') : '';
  const oshgan = o.oshgan_soni > 0 ? t('{n} ta ishning hajmi smeta va kelishuvdagidan ko‘p', { n: String(o.oshgan_soni) }) : '';
  return {
    kod: o.kod, sarlavha: t('Qo‘shimcha kelishuvga bog‘lanmagan ishlar bor'),
    matn: `${[yangi, oshgan].filter(Boolean).join(', ')}.${o.kutilmoqda_soni > 0 ? ` ${t('Ulardan {n} tasi korrektirovkada kelishuvni kutmoqda.', { n: String(o.kutilmoqda_soni) })}` : ''}`,
    manba: null, qadam: t('Ularni korrektirovkaga qo‘shing va qo‘shimcha kelishuvga bog‘lang.'),
  };
}

export const TEKSHIRILMADI_MATN = (kod: string, sabab?: string | null, soni?: number, t: Tarjimon = joriyTil): string | null => {
  if (kod === 'HAJM_NOMALUM') return t('{n} ta ishning smeta hajmi yozilmagan, oshgan-oshmagani tekshirilmadi.', { n: String(soni ?? 1) });
  if (kod === 'PUL_YOPIQ') return t('Shartnoma va ekspertiza summalari sizga ochiq emas, shu qismi ko‘rsatilmadi.');
  if (kod !== 'SHARTNOMA_SUMMASI') return null;
  if (sabab === 'SHARTNOMA_BOG_YOQ') return t('Shartnoma summasi tekshirilmadi: obyekt shartnomaga bog‘lanmagan.');
  if (sabab === 'SHARTNOMA_SUMMA_YOQ') return t('Shartnoma summasi tekshirilmadi: shartnomaga summa kiritilmagan.');
  return t('Shartnoma summasi tekshirilmadi.');
};

export type F2OgohMatnlari = { ogohlar: Array<{ kod: F2Ogoh['kod']; sarlavha: string; matn: string; qismlar: string[]; manba: string | null; qadam: string }>; tekshirilmadi: string[] };
/** Bitta javob — bitta matn: F-2 sahifasi, Telegram va ilova shu natijani ko'rsatadi, raqam yoki manba hech birida qayta yozilmaydi. */
export function f2OgohMatnlari(d: Pick<F2OgohJavob, 'ogohlar' | 'tekshirilmadi'>, t: Tarjimon = joriyTil): F2OgohMatnlari {
  return {
    ogohlar: (d.ogohlar ?? []).map((o) => {
      const m = ogohMatni(o, t);
      return { kod: m.kod, sarlavha: m.sarlavha, matn: m.matn, manba: m.manba, qadam: m.qadam, qismlar: (m.qismlar ?? []).map((q) => `${qismMatni(q, t)} (${qismSababi(q, t)})`) };
    }),
    tekshirilmadi: (d.tekshirilmadi ?? []).map((x) => TEKSHIRILMADI_MATN(x.kod, x.sabab, x.soni, t)).filter((x): x is string => !!x),
  };
}

/**
 * lib/hr/hujjat/kirish.ts — kadr hujjatlari (buyruqlar, mehnat shartnomasi, shaxsiy karta) uchun KIRISH: sof mantiq (tarmoq yo'q).
 * Har maydon saqlangan HR ma'lumotidan keladi va MANBASI saqlanadi (xodim kartasi / kompaniya profili / HR sozlamasi / biriktirilgan obyekt / shu hujjatda
 * qo'lda yozilgan). Ustunlik: shu hujjatda yozilgan > HR/kompaniya ma'lumoti > bo'sh. Noma'lum maydon o'ylab topilmaydi — bo'sh (null) qoladi.
 * Ruxsat: maosh raqami faqat `ruxsat.maosh` bo'lsa (HR da `maosh_yopiq` bo'lmasa) kiradi; PII (PINFL, pasport, telefon, manzil) — `ruxsat.pii`.
 */
import type { HrBazaTuri, HrXodim } from '../../../api/t2-hr';
import type { KompaniyaProfil } from '../../../api/kompaniya-profil-yuklovchi';

export type HrHujjatTuri = 'qabul_buyruq' | 'bosh_buyruq' | 'tatil_buyruq' | 'mehnat_shartnoma' | 'shaxsiy_karta' | 'tabel';
export const HR_BUYRUQ_TURLARI: readonly HrHujjatTuri[] = ['qabul_buyruq', 'bosh_buyruq', 'tatil_buyruq', 'mehnat_shartnoma', 'shaxsiy_karta'];

/** Foydalanuvchiga ko'rinadigan nomlar (t() bilan tarjima qilinadi). */
export const HR_HUJJAT_NOMI: Record<HrHujjatTuri, string> = {
  qabul_buyruq: 'Ishga qabul buyrug‘i',
  bosh_buyruq: 'Ishdan bo‘shatish buyrug‘i',
  tatil_buyruq: 'Ta’til buyrug‘i',
  mehnat_shartnoma: 'Mehnat shartnomasi',
  shaxsiy_karta: 'Xodimning shaxsiy kartasi',
  tabel: 'Ish vaqti tabeli',
};

/**
 * Token kaliti (meta.hujjat). FAQAT mavjud kalit qayta ishlatiladi. Tabel — ish haqi hisobining kirish hujjati, shu oilaning mavjud kaliti.
 * Buyruq/shartnoma/karta uchun mos MAVJUD kalit yo'q → null: yuklab berish yopiq, egasi kalit tasdiqlamaguncha (yangi kalit o'ylab topilmaydi).
 */
export const HR_HUJJAT_TOKEN: Record<HrHujjatTuri, string | null> = {
  qabul_buyruq: null, bosh_buyruq: null, tatil_buyruq: null, mehnat_shartnoma: null, shaxsiy_karta: null,
  tabel: 'ISH_HAQI_VEDOMOST',
};

export type Manba = 'xodim' | 'kompaniya' | 'sozlama' | 'obyekt' | 'qolda' | 'bugun' | 'tatil';
export const MANBA_NOMI: Record<Manba, string> = {
  xodim: 'xodim kartasidan', kompaniya: 'kompaniya profilidan', sozlama: 'HR sozlamasidan', obyekt: 'biriktirilgan obyektdan',
  qolda: 'shu hujjatda yozilgan', bugun: 'bugungi sana', tatil: 'tatil rejasidan',
};
export type Q = { v: string | null; m: Manba | null };

export type KadrRuxsat = { maosh: boolean; pii: boolean };
/** Shu hujjatda qo'lda yozilgan qiymatlar (kalit → matn). Berilgan kalit (hatto bo'sh) avtomatik qiymatni almashtiradi. */
export type KadrQolda = Partial<Record<QKalit, string>>;

export const Q_KALITLAR = [
  'raqam', 'sana', 'asos', 'muddat', 'sinov', 'bolim', 'obyekt', 'lavozim', 'qabulSana', 'boshSana', 'rahbar', 'rahbarLavozim',
  'tatilTuri', 'tatilDan', 'tatilGacha', 'ism', 'grafik', 'kunSoat', 'pinfl', 'pasport', 'xTelefon', 'xManzil',
] as const;
export type QKalit = typeof Q_KALITLAR[number];

export type KadrKirish = {
  ruxsat: KadrRuxsat;
  kompaniyaNom: Q; inn: Q; manzil: Q; telefon: Q; bank: Q; hisobRaqam: Q; mfo: Q; boshHisobchi: Q;
  rahbar: Q; rahbarLavozim: Q;
  ism: Q; lavozim: Q; qabulSana: Q; boshSana: Q; grafik: Q; kunSoat: Q; bolim: Q; obyekt: Q;
  pinfl: Q; pasport: Q; xTelefon: Q; xManzil: Q;
  /** null — foydalanuvchida maosh ko'rish ruxsati yo'q (raqam hujjatga umuman kirmaydi). */
  maosh: { turi: HrBazaTuri | null; summa: number | null } | null;
  raqam: Q; sana: Q; asos: Q; muddat: Q; sinov: Q; tatilTuri: Q; tatilDan: Q; tatilGacha: Q;
};

const s = (v: unknown): string | null => { const x = typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : ''; return x || null; };

export type KirishManba = {
  xodim: HrXodim | null | undefined;
  kompaniya: KompaniyaProfil | null | undefined;
  /** HR sozlamasidagi ish kuni soati (kun_soat). */
  kunSoat?: number | null;
  ruxsat: KadrRuxsat;
  qolda?: KadrQolda;
  /** Buyruq sanasi uchun bugungi sana (Asia/Tashkent) — chaqiruvchi beradi. */
  bugun?: string | null;
};

export function kirishYasa(k: KirishManba): KadrKirish {
  const x = k.xodim ?? null;
  const c = k.kompaniya ?? null;
  const qo = k.qolda ?? {};
  /** Ustunlik: qo'lda > avtomatik > bo'sh. */
  const tanla = (kalit: QKalit | null, avto: string | null, manba: Manba): Q => {
    if (kalit && Object.prototype.hasOwnProperty.call(qo, kalit)) return { v: s(qo[kalit]), m: 'qolda' };
    return avto ? { v: avto, m: manba } : { v: null, m: null };
  };
  const bittaObyekt = x && x.obyektlar && x.obyektlar.length === 1 ? s(x.obyektlar[0].obyekt) : null;
  const pii = k.ruxsat.pii ? x?.pii ?? null : null;
  const maosh = k.ruxsat.maosh && x ? { turi: x.baza_turi ?? null, summa: x.baza_summa != null && Number.isFinite(x.baza_summa) ? x.baza_summa : null } : null;
  return {
    ruxsat: k.ruxsat,
    kompaniyaNom: tanla(null, s(c?.toliq_nom) ?? s(c?.nom), 'kompaniya'),
    inn: tanla(null, s(c?.inn), 'kompaniya'), manzil: tanla(null, s(c?.manzil), 'kompaniya'), telefon: tanla(null, s(c?.telefon), 'kompaniya'),
    bank: tanla(null, s(c?.bank), 'kompaniya'), hisobRaqam: tanla(null, s(c?.hisob_raqam), 'kompaniya'), mfo: tanla(null, s(c?.mfo), 'kompaniya'),
    boshHisobchi: tanla(null, s(c?.bosh_hisobchi), 'kompaniya'),
    rahbar: tanla('rahbar', s(c?.rahbar), 'kompaniya'), rahbarLavozim: tanla('rahbarLavozim', s(c?.rahbar_lavozimi), 'kompaniya'),
    ism: tanla('ism', s(x?.ism), 'xodim'), lavozim: tanla('lavozim', s(x?.lavozim), 'xodim'),
    qabulSana: tanla('qabulSana', s(x?.qabul_sana), 'xodim'), boshSana: tanla('boshSana', s(x?.bosh_sana), 'xodim'),
    grafik: tanla('grafik', x?.grafik ? String(x.grafik) : null, 'xodim'), kunSoat: tanla('kunSoat', k.kunSoat != null && Number.isFinite(k.kunSoat) ? String(k.kunSoat) : null, 'sozlama'),
    bolim: tanla('bolim', null, 'xodim'), obyekt: tanla('obyekt', bittaObyekt, 'obyekt'),
    pinfl: tanla('pinfl', s(pii?.pinfl), 'xodim'), pasport: tanla('pasport', s(pii?.pasport), 'xodim'),
    xTelefon: tanla('xTelefon', s(pii?.telefon), 'xodim'), xManzil: tanla('xManzil', s(pii?.manzil), 'xodim'),
    maosh,
    raqam: tanla('raqam', null, 'qolda'), sana: tanla('sana', s(k.bugun), 'bugun'), asos: tanla('asos', null, 'qolda'),
    muddat: tanla('muddat', null, 'qolda'), sinov: tanla('sinov', null, 'qolda'),
    tatilTuri: tanla('tatilTuri', null, 'qolda'), tatilDan: tanla('tatilDan', null, 'qolda'), tatilGacha: tanla('tatilGacha', null, 'qolda'),
  };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const sanaRu = (iso: string | null | undefined): string | null => (iso && ISO.test(iso) ? iso.split('-').reverse().join('.') : null);

/** Ikki sana (YYYY-MM-DD) orasidagi kalendar kunlar soni (ikkala chekka kiradi); noto'g'ri yoki teskari — null. */
export function kalendarKunlar(dan: string | null, gacha: string | null): number | null {
  if (!dan || !gacha || !ISO.test(dan) || !ISO.test(gacha)) return null;
  const a = Date.UTC(+dan.slice(0, 4), +dan.slice(5, 7) - 1, +dan.slice(8, 10));
  const b = Date.UTC(+gacha.slice(0, 4), +gacha.slice(5, 7) - 1, +gacha.slice(8, 10));
  const n = Math.round((b - a) / 86_400_000) + 1;
  return n >= 1 ? n : null;
}

export type Yetishmaydi = { kalit: string; nom: string; sabab: string };
const Y = (kalit: string, nom: string, sabab: string): Yetishmaydi => ({ kalit, nom, sabab });
const YOPIQ_MAOSH = 'данные об оплате труда закрыты для вашей роли';
const YOPIQ_PII = 'личные данные закрыты для вашей роли';

/** Hujjat turi bo'yicha yetishmaydigan maydonlar (rus matni — hujjatdagi «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» va UI belgisi uchun). Tabel — alohida (tabelYetishmaydi). */
export function yetishmaydi(tur: Exclude<HrHujjatTuri, 'tabel'>, k: KadrKirish): Yetishmaydi[] {
  const r: Yetishmaydi[] = [];
  const yoq = (q: Q) => !q.v;
  const umumiy = () => { if (yoq(k.kompaniyaNom)) r.push(Y('kompaniyaNom', 'Организация', 'не указано наименование организации')); if (yoq(k.ism)) r.push(Y('ism', 'Ф.И.О. работника', 'не указано Ф.И.О.')); };
  const buyruq = () => {
    if (yoq(k.raqam)) r.push(Y('raqam', 'Номер приказа', 'не указан номер'));
    if (yoq(k.sana)) r.push(Y('sana', 'Дата приказа', 'не указана дата'));
    if (yoq(k.rahbar)) r.push(Y('rahbar', 'Руководитель', 'не указан руководитель организации (Ф.И.О.)'));
    if (yoq(k.lavozim)) r.push(Y('lavozim', 'Должность', 'не указана должность работника'));
  };
  const maosh = () => {
    if (!k.maosh) r.push(Y('maosh', 'Оплата труда', YOPIQ_MAOSH));
    else if (k.maosh.turi !== 'donabay' && k.maosh.summa == null) r.push(Y('maosh', 'Оплата труда', 'не указан оклад / ставка в карточке работника'));
  };
  umumiy();
  if (tur === 'qabul_buyruq') {
    buyruq();
    if (yoq(k.qabulSana)) r.push(Y('qabulSana', 'Дата приёма', 'не указана дата приёма на работу'));
    if (yoq(k.bolim)) r.push(Y('bolim', 'Подразделение', 'в системе нет подразделения работника'));
    if (yoq(k.asos)) r.push(Y('asos', 'Основание', 'не указан трудовой договор (номер, дата)'));
    maosh();
  } else if (tur === 'bosh_buyruq') {
    buyruq();
    if (yoq(k.boshSana)) r.push(Y('boshSana', 'Дата увольнения', 'не указана дата прекращения трудового договора'));
    if (yoq(k.asos)) r.push(Y('asos', 'Основание', 'не указано основание прекращения трудового договора'));
  } else if (tur === 'tatil_buyruq') {
    buyruq();
    if (yoq(k.tatilTuri)) r.push(Y('tatilTuri', 'Вид отпуска', 'не указан вид отпуска'));
    if (yoq(k.tatilDan) || yoq(k.tatilGacha)) r.push(Y('tatilDan', 'Период отпуска', 'не указаны даты начала и окончания'));
    else if (kalendarKunlar(k.tatilDan.v, k.tatilGacha.v) == null) r.push(Y('tatilGacha', 'Период отпуска', 'дата окончания раньше даты начала или дата неверна'));
    if (yoq(k.asos)) r.push(Y('asos', 'Основание', 'не указано основание (например, заявление работника)'));
  } else if (tur === 'mehnat_shartnoma') {
    if (yoq(k.lavozim)) r.push(Y('lavozim', 'Должность', 'не указана должность работника'));
    if (yoq(k.qabulSana)) r.push(Y('qabulSana', 'Дата начала работы', 'не указана дата приёма на работу'));
    if (yoq(k.muddat)) r.push(Y('muddat', 'Срок договора', 'не указан срок трудового договора'));
    if (yoq(k.inn)) r.push(Y('inn', 'ИНН работодателя', 'не указан ИНН организации'));
    if (yoq(k.manzil)) r.push(Y('manzil', 'Адрес работодателя', 'не указан адрес организации'));
    if (yoq(k.rahbar)) r.push(Y('rahbar', 'Руководитель', 'не указан руководитель организации (Ф.И.О.)'));
    if (yoq(k.grafik)) r.push(Y('grafik', 'График работы', 'не указан график (5/6-дневная неделя)'));
    maosh();
    if (!k.ruxsat.pii) r.push(Y('pii', 'Паспорт, ПИНФЛ, адрес работника', YOPIQ_PII));
    else for (const [kl, nom] of [['pasport', 'Паспорт работника'], ['pinfl', 'ПИНФЛ работника'], ['xManzil', 'Адрес работника']] as const) if (yoq(k[kl])) r.push(Y(kl, nom, 'не указано в карточке работника'));
  } else {
    if (yoq(k.lavozim)) r.push(Y('lavozim', 'Должность', 'не указана должность работника'));
    if (yoq(k.qabulSana)) r.push(Y('qabulSana', 'Дата приёма', 'не указана дата приёма на работу'));
    if (yoq(k.bolim)) r.push(Y('bolim', 'Подразделение', 'в системе нет подразделения работника'));
    maosh();
    if (!k.ruxsat.pii) r.push(Y('pii', 'Паспорт, ПИНФЛ, адрес, телефон', YOPIQ_PII));
    else for (const [kl, nom] of [['pasport', 'Паспорт'], ['pinfl', 'ПИНФЛ'], ['xManzil', 'Адрес'], ['xTelefon', 'Телефон']] as const) if (yoq(k[kl])) r.push(Y(kl, nom, 'не указано в карточке работника'));
    r.push(Y('qoshimcha', 'Дата рождения, гражданство, образование, семейное положение, воинский учёт', 'в системе нет таких полей — заполняются вручную'));
  }
  return r;
}

/**
 * Bank: chiquvchi to'lovlar -> платёжное поручение.
 *  1) `bank1cMatn` — «1CClientBankExchange» (v1.03) oddiy matn fayli (windows-1251 yoki UTF-8, CRLF).
 *  2) `ppExcel` — chop etiladigan Excel (hujjat-yozuvchi `RasmiyVaraq`, har to'lov — alohida varaq).
 * Rekvizitlar FAQAT saqlangan kompaniya profili va kontragentdan olinadi; yetishmasa (yoki formati noto'g'ri bo'lsa) shu to'lov
 * eksportdan chiqariladi va ro'yxat qaytadi — taxmin YO'Q. Summa tiyinigacha aniq (bigint), yaxlitlash yo'q.
 * Haqiqiy bank mijoz dasturida sinalmagan: БИК maydonlariga MFO yoziladi (bizning moslashtirish) — har bank bilan tekshiriladi.
 */
import { t } from '../../../i18n/til';
import type { BuxTolov } from '../../../api/t2-bux-hisob';
import type { KompaniyaProfil } from '../../../api/kompaniya-profil-yuklovchi';
import type { Kontragent } from '../../../api/t2-kontragent';
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type Qiymat } from '../../hujjat-yozuvchi';
import { summaSozBilan } from '../../hujjat-yozuvchi/propis';
import { stirYaroqli, stirToza } from '../../esf/esf-tayyorlash';
import { bankMatn, matnBaytga, SATR_OXIRI, type Kodlash } from './kodlash';
import { tiyinKorsat, tiyinMatn, tiyinOl, tiyinSonga, tiyinYigindi } from './tiyin';

export type PPTomon = { nom: string; inn: string; hisob: string; mfo: string; bank: string | null };
export type PPQator = {
  tolovId: number; raqam: string; sana: string; tiyin: bigint;
  tolovchi: PPTomon; oluvchi: PPTomon; maqsad: string; shartnomaRaqam: string | null;
};
export type PPBloklangan = { tolovId: number; raqam: string | null; kontragent: string | null; sana: string; yetishmaydi: string[] };
export type PPNatija = {
  tayyor: PPQator[]; bloklangan: PPBloklangan[];
  /** Davrdagi barcha chiquvchi to'lovlar (tiyin) = tayyor + bloklangan; sverka qatori uchun. */
  jamiTiyin: bigint; tayyorTiyin: bigint; bloklanganTiyin: bigint; summaNoaniq: number;
};

const raqamlar = (s: string | null | undefined) => (s ?? '').replace(/[\s-]/g, '');
const HISOB = /^\d{20}$/;
const MFO = /^\d{5}$/;
const SANA = /^\d{4}-\d{2}-\d{2}/;

function tomonTekshir(yorliq: string, p: { nom: string | null | undefined; inn: string | null | undefined; hisob: string | null | undefined; mfo: string | null | undefined }, yetishmaydi: string[]): void {
  if (!(p.nom ?? '').trim()) yetishmaydi.push(`${yorliq}: ${t('nomi yo‘q')}`);
  if (!stirToza(p.inn)) yetishmaydi.push(`${yorliq}: ${t('STIR yo‘q')}`);
  else if (!stirYaroqli(p.inn)) yetishmaydi.push(`${yorliq}: ${t('STIR noto‘g‘ri (9 yoki 14 raqam)')}`);
  if (!raqamlar(p.hisob)) yetishmaydi.push(`${yorliq}: ${t('hisob raqam yo‘q')}`);
  else if (!HISOB.test(raqamlar(p.hisob))) yetishmaydi.push(`${yorliq}: ${t('hisob raqam noto‘g‘ri (20 raqam)')}`);
  if (!raqamlar(p.mfo)) yetishmaydi.push(`${yorliq}: ${t('MFO yo‘q')}`);
  else if (!MFO.test(raqamlar(p.mfo))) yetishmaydi.push(`${yorliq}: ${t('MFO noto‘g‘ri (5 raqam)')}`);
}

/** Chiquvchi to'lovlardan to'lov topshiriqlari: tayyorlari va rekvizit yetishmaganlari (sababi bilan). */
export function ppTayyorla(p: { tolovlar: ReadonlyArray<BuxTolov>; kompaniya: KompaniyaProfil | null; kontragentlar: ReadonlyArray<Kontragent> }): PPNatija {
  const tayyor: PPQator[] = [];
  const bloklangan: PPBloklangan[] = [];
  let jami = 0n; let tayyorJami = 0n; let blokJami = 0n; let noaniq = 0;
  const chiqim = p.tolovlar.filter((x) => x.yonalish === 'chiqim').sort((a, b) => (a.sana === b.sana ? a.id - b.id : a.sana < b.sana ? -1 : 1));
  const byId = new Map(p.kontragentlar.map((k) => [k.id, k]));
  for (const x of chiqim) {
    const yetishmaydi: string[] = [];
    const k = x.kontragent_id != null ? byId.get(x.kontragent_id) : undefined;
    const tiyin = tiyinOl(x.summa);
    if (tiyin == null) { noaniq++; yetishmaydi.push(t('summa tiyinga aniq emas')); }
    else if (tiyin <= 0n) yetishmaydi.push(t('summa 0 yoki manfiy'));
    else jami += tiyin;
    if (!SANA.test(x.sana ?? '')) yetishmaydi.push(t('sana yo‘q'));
    if (!(x.hujjat_raqam ?? '').trim()) yetishmaydi.push(t('to‘lov hujjati raqami yo‘q'));
    const maqsad = bankMatn(x.izoh) || (x.shartnoma_raqam ? `Оплата по договору № ${bankMatn(x.shartnoma_raqam)}` : '');
    if (!maqsad) yetishmaydi.push(t('to‘lov maqsadi yo‘q (izoh ham, shartnoma raqami ham yo‘q)'));
    if (!p.kompaniya) yetishmaydi.push(t('kompaniya profili o‘qilmadi'));
    else tomonTekshir(t('To‘lovchi (kompaniya)'), { nom: p.kompaniya.toliq_nom || p.kompaniya.nom, inn: p.kompaniya.inn, hisob: p.kompaniya.hisob_raqam, mfo: p.kompaniya.mfo }, yetishmaydi);
    if (p.kompaniya && !(p.kompaniya.bank ?? '').trim()) yetishmaydi.push(`${t('To‘lovchi (kompaniya)')}: ${t('bank nomi yo‘q')}`);
    if (!k) yetishmaydi.push(t('Oluvchi: kontragent aniqlanmagan'));
    else tomonTekshir(t('Oluvchi'), { nom: k.nom, inn: k.inn, hisob: k.hisob_raqam, mfo: k.mfo }, yetishmaydi);

    if (yetishmaydi.length > 0 || !p.kompaniya || !k || tiyin == null) {
      if (tiyin != null && tiyin > 0n) blokJami += tiyin;
      bloklangan.push({ tolovId: x.id, raqam: (x.hujjat_raqam ?? '').trim() || null, kontragent: x.kontragent ?? k?.nom ?? null, sana: x.sana, yetishmaydi });
      continue;
    }
    tayyorJami += tiyin;
    tayyor.push({
      tolovId: x.id, raqam: (x.hujjat_raqam ?? '').trim(), sana: x.sana.slice(0, 10), tiyin, maqsad, shartnomaRaqam: x.shartnoma_raqam,
      tolovchi: { nom: bankMatn(p.kompaniya.toliq_nom || p.kompaniya.nom), inn: stirToza(p.kompaniya.inn), hisob: raqamlar(p.kompaniya.hisob_raqam), mfo: raqamlar(p.kompaniya.mfo), bank: bankMatn(p.kompaniya.bank) },
      oluvchi: { nom: bankMatn(k.nom), inn: stirToza(k.inn), hisob: raqamlar(k.hisob_raqam), mfo: raqamlar(k.mfo), bank: null },
    });
  }
  return { tayyor, bloklangan, jamiTiyin: jami, tayyorTiyin: tayyorJami, bloklanganTiyin: blokJami, summaNoaniq: noaniq };
}

const ddmmyyyy = (s: string) => s.slice(0, 10).split('-').reverse().join('.');
const p2 = (n: number) => String(n).padStart(2, '0');

export type Bank1cOpt = { kodlash: Kodlash; dan: string; gacha: string; yaratildi: Date };
export type Bank1cNatija = { matn: string; bytes: Uint8Array; kodlanmagan: string[]; faylNomi: string };

/** «1CClientBankExchange» v1.03: sarlavha + har to'lov uchun «СекцияДокумент=Платежное поручение». Satr oxiri CRLF. */
export function bank1cMatn(qatorlar: ReadonlyArray<PPQator>, o: Bank1cOpt): Bank1cNatija {
  const L: string[] = [];
  const kv = (k: string, v: string) => L.push(`${k}=${v}`);
  L.push('1CClientBankExchange');
  kv('ВерсияФормата', '1.03');
  kv('Кодировка', o.kodlash === 'utf-8' ? 'UTF-8' : 'Windows');
  kv('Отправитель', 'QURAI');
  kv('Получатель', '');
  kv('ДатаСоздания', `${p2(o.yaratildi.getDate())}.${p2(o.yaratildi.getMonth() + 1)}.${o.yaratildi.getFullYear()}`);
  kv('ВремяСоздания', `${p2(o.yaratildi.getHours())}:${p2(o.yaratildi.getMinutes())}:${p2(o.yaratildi.getSeconds())}`);
  kv('ДатаНачала', ddmmyyyy(o.dan));
  kv('ДатаКонца', ddmmyyyy(o.gacha));
  for (const h of [...new Set(qatorlar.map((q) => q.tolovchi.hisob))]) kv('РасчСчет', h);
  for (const q of qatorlar) {
    L.push('СекцияДокумент=Платежное поручение');
    kv('Номер', q.raqam);
    kv('Дата', ddmmyyyy(q.sana));
    kv('Сумма', tiyinMatn(q.tiyin));
    kv('ПлательщикСчет', q.tolovchi.hisob);
    kv('Плательщик', `ИНН ${q.tolovchi.inn} ${q.tolovchi.nom}`);
    kv('ПлательщикИНН', q.tolovchi.inn);
    kv('Плательщик1', q.tolovchi.nom);
    kv('ПлательщикРасчСчет', q.tolovchi.hisob);
    kv('ПлательщикБанк1', q.tolovchi.bank ?? '');
    kv('ПлательщикБИК', q.tolovchi.mfo);
    kv('ПолучательСчет', q.oluvchi.hisob);
    kv('Получатель', `ИНН ${q.oluvchi.inn} ${q.oluvchi.nom}`);
    kv('ПолучательИНН', q.oluvchi.inn);
    kv('Получатель1', q.oluvchi.nom);
    kv('ПолучательРасчСчет', q.oluvchi.hisob);
    kv('ПолучательБанк1', q.oluvchi.bank ?? '');
    kv('ПолучательБИК', q.oluvchi.mfo);
    kv('ВидОплаты', '01');
    kv('НазначениеПлатежа', q.maqsad);
    L.push('КонецДокумента');
  }
  L.push('КонецФайла');
  const matn = L.join(SATR_OXIRI) + SATR_OXIRI;
  const { bytes, kodlanmagan } = matnBaytga(matn, o.kodlash);
  return { matn, bytes, kodlanmagan, faylNomi: `QURAI_bank_${o.dan}_${o.gacha}.txt` };
}

const varaqNomi = (raqam: string, i: number, band: Set<string>) => {
  let nom = `ПП ${raqam}`.replace(/[\\/?*[\]:]/g, '_').slice(0, 28);
  if (band.has(nom)) nom = `${nom.slice(0, 24)}~${i}`;
  band.add(nom);
  return nom;
};

/** Chop etiladigan платёжное поручение (Excel, rus tilida): har to'lov — alohida varaq. */
export function ppExcel(qatorlar: ReadonlyArray<PPQator>, o: { dan: string; gacha: string }): { bytes: Uint8Array; faylNomi: string } {
  const band = new Set<string>();
  const varaqlar = qatorlar.map((q, i) => {
    const v = new RasmiyVaraq({
      nom: varaqNomi(q.raqam, i, band), kattaHarf: false,
      sarlavha: `ПЛАТЁЖНОЕ ПОРУЧЕНИЕ № ${q.raqam}`,
      ostSarlavha: [`от ${ddmmyyyy(q.sana)}`, 'Реквизиты взяты из профиля организации и карточки контрагента; суммы в сумах.'],
      ustunlar: [
        { sarlavha: 'Показатель', kenglik: 28, tur: 'matn' },
        { sarlavha: 'Плательщик', kenglik: 44, tur: 'matn' },
        { sarlavha: 'Получатель', kenglik: 44, tur: 'matn' },
      ],
      yonalish: 'landscape',
    });
    const R = (a: string, b: string | null, c: string | null) => v.qator('oddiy', () => [a, b, c] as Qiymat[]);
    R('Наименование', q.tolovchi.nom, q.oluvchi.nom);
    R('ИНН (СТИР)', q.tolovchi.inn, q.oluvchi.inn);
    R('Расчётный счёт', q.tolovchi.hisob, q.oluvchi.hisob);
    R('Банк', q.tolovchi.bank, null);
    R('МФО', q.tolovchi.mfo, q.oluvchi.mfo);
    v.qator('jami', () => ['Сумма (сум)', tiyinKorsat(q.tiyin), null] as Qiymat[]);
    R('Сумма прописью', summaSozBilan(tiyinSonga(q.tiyin)), null);
    R('Назначение платежа', q.maqsad, null);
    v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
    return v;
  });
  const { bytes } = rasmiyKitob(varaqlar);
  const jami = tiyinYigindi(qatorlar.map((q) => q.tiyin));
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: null, hujjat: `ПЛАТЁЖНЫЕ_ПОРУЧЕНИЯ_${qatorlar.length}_шт_${tiyinMatn(jami)}`, davr: `${o.dan}_${o.gacha}` }) };
}

/**
 * schet-hujjat.ts — «Счёт на оплату» (schet) va «Акт выполненных работ (оказанных услуг)» (token sotib olish, B2B).
 * YAGONA PDF dvigateli (hujjat-pdf/pdf.ts) ga beriladigan ko'rinish modeli (KorinishVaraq) QO'LDA quriladi; ikkinchi PDF kutubxonasi yo'q.
 * Rasmiy hujjatlar RUS tilida (AGENTS §2a). Pul hisobi YO'Q: summa serverdagi schetdan AYNAN; QQS faqat mavjud yadro (lib/kvitansiya/qqs) orqali, foiz noma'lum bo'lsa — hech narsa uydirilmaydi.
 * ESF (e-faktura) integratsiyasi bu yerda YO'Q (kelajak ishi).
 */
import type { KorinishKatak, KorinishQator, KorinishVaraq } from '../hujjat-yozuvchi/korinish';
import { qqsBilan, sonMatn } from '../kvitansiya/qqs';
import type { Schet, SchetTomon } from '../../api/t2-schet';

const TIL = 'ru-RU';
const UST = [{ c: 0, kenglik: 5 }, { c: 1, kenglik: 44 }, { c: 2, kenglik: 8 }, { c: 3, kenglik: 8 }, { c: 4, kenglik: 15 }, { c: 5, kenglik: 16 }];

const katak = (c: number, matn: string, o: Partial<KorinishKatak> = {}): KorinishKatak => ({ c, matn, son: null, qalin: false, kursiv: false, fon: null, tekis: 'left', span: 1, formula: false, ...o });
const keng = (matn: string, o: Partial<KorinishKatak> = {}): KorinishKatak => katak(0, matn, { span: 6, ...o });

export const sanaRu = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString(TIL, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const bor = (v: string | null | undefined, nom: string) => (v && v.trim() ? `${nom} ${v.trim()}` : '');
const tomonMatn = (t: SchetTomon): string => [t.nom, bor(t.inn, 'ИНН'), bor(t.mfo, 'МФО'), bor(t.hisob_raqam, 'р/с'), t.bank ? `в ${t.bank}` : '', t.manzil ? `адрес: ${t.manzil}` : '']
  .filter((x) => x && String(x).trim()).join(', ');
/** Faqat formatlash (BigInt tiyin orqali, float hisob yo'q). */
const son2 = (n: number | string): string => { const q = qqsBilan(n, 0); return q ? sonMatn(q.netto, TIL) : '—'; };
const som = son2;

/** QQS yozuvi (yagona yadro): foiz bor bo'lsa — foiz, QQS summasi va QQS bilan jami; yo'q bo'lsa — halol «не определён». */
export function qqsYozuv(summa: number, foiz: number | null): { qator: string; narxQQSsiz: string } {
  const n = qqsBilan(summa, foiz);
  if (!n) return { qator: 'Ставка НДС не определена — уточните у поставщика.', narxQQSsiz: 'Сумма указана без НДС.' };
  return {
    qator: `Сумма указана без НДС. НДС (${sonMatn(n.foiz, TIL)}%) — ${sonMatn(n.qqs, TIL)} сум; всего с НДС — ${sonMatn(n.jami, TIL)} сум.`,
    narxQQSsiz: 'Сумма указана без НДС.',
  };
}

const qator = (r: number, turi: KorinishQator['turi'], kataklar: KorinishKatak[]): KorinishQator => ({ r, turi, kataklar });

function jadvalBoshi(r0: number, xizmat: string[]): { qatorlar: KorinishQator[]; raqamQatori: number } {
  const bosh = ['№', 'Наименование', 'Ед.', 'Кол-во', 'Цена, сум', 'Сумма, сум'].map((m, i) => katak(i, m, { qalin: true, tekis: 'center', fon: 'EBEBEB' }));
  const raq = ['1', '2', '3', '4', '5', '6'].map((m, i) => katak(i, m, { tekis: 'center' }));
  void xizmat;
  return { qatorlar: [qator(r0, 'sarlavha', bosh), qator(r0 + 1, 'sarlavha', raq)], raqamQatori: r0 + 1 };
}

function xizmatNomi(s: Schet): string { return `Информационно-вычислительные услуги платформы QURAI: ${s.paket_nom} (${son2(s.token)} токенов)`; }

function xizmatQatori(r: number, s: Schet): KorinishQator[] {
  const summa = Number(s.summa_som);
  return [
    qator(r, 'oddiy', [katak(0, '1', { tekis: 'center' }), katak(1, xizmatNomi(s)), katak(2, 'пакет', { tekis: 'center' }), katak(3, '1', { tekis: 'right' }), katak(4, som(summa), { tekis: 'right', son: summa }), katak(5, som(summa), { tekis: 'right', son: summa })]),
    qator(r + 1, 'jami', [katak(0, 'Итого к оплате:', { span: 5, qalin: true, tekis: 'right' }), katak(5, som(summa), { qalin: true, tekis: 'right', son: summa })]),
  ];
}

/** «Счёт на оплату» — to'lov maqsadida schet raqami bor. Rekvizitlar schetdagi snapshotdan (keyin o'zgarmaydi). */
export function schetVaraq(s: Schet): KorinishVaraq[] {
  const raqam = s.raqam ?? `№${s.id}`;
  const q = qqsYozuv(Number(s.summa_som), s.qqs_foiz);
  const maqsad = `Оплата за информационно-вычислительные услуги платформы QURAI (${s.paket_nom}) по счёту № ${raqam} от ${sanaRu(s.yaratildi)}. ${q.narxQQSsiz}`;
  const titul: KorinishQator[] = [
    qator(1, 'sarlavha', [keng(`Счёт на оплату № ${raqam} от ${sanaRu(s.yaratildi)}`, { qalin: true, tekis: 'center' })]),
    qator(2, 'oddiy', [keng(`Поставщик: ${tomonMatn(s.bizning)}`)]),
    qator(3, 'oddiy', [keng(`Покупатель: ${tomonMatn({ ...s.mijoz, hisob_raqam: s.mijoz.hisob_raqam, mfo: s.mijoz.mfo })}`)]),
    qator(4, 'oddiy', [keng(`Назначение платежа: ${maqsad}`)]),
  ];
  const { qatorlar: bosh, raqamQatori } = jadvalBoshi(5, []);
  const tana = xizmatQatori(7, s);
  const tail: KorinishQator[] = [
    qator(9, 'oddiy', [keng(q.qator)]),
    qator(10, 'oddiy', [keng(`Оплата производится банковским переводом на расчётный счёт Поставщика. Токены зачисляются на баланс Покупателя после поступления оплаты. Счёт действителен 10 банковских дней.`)]),
    qator(11, 'oddiy', [keng(`Директор: ____________ ${s.bizning.direktor ?? ''}`)]),
  ];
  return [{ nom: 'Счёт', ustunlar: UST, qatorlar: [...titul, ...bosh, ...tana, ...tail], raqamQatori }];
}

/** «Акт выполненных работ (оказанных услуг)» — FAQAT to'langan schet uchun (buxgalter uchun oddiy akt; ESF yo'q). */
export function aktVaraq(s: Schet): KorinishVaraq[] {
  if (s.holat !== 'tolandi') throw new Error('AKT_FAQAT_TOLANGAN');
  const raqam = s.raqam ?? `№${s.id}`;
  const aktRaqam = s.akt_raqam ?? `A-${raqam}`;
  const q = qqsYozuv(Number(s.summa_som), s.qqs_foiz);
  const titul: KorinishQator[] = [
    qator(1, 'sarlavha', [keng(`Акт № ${aktRaqam} от ${sanaRu(s.tolandi_vaqt)}`, { qalin: true, tekis: 'center' })]),
    qator(2, 'sarlavha', [keng('выполненных работ (оказанных услуг)', { tekis: 'center' })]),
    qator(3, 'oddiy', [keng(`Исполнитель: ${tomonMatn(s.bizning)}`)]),
    qator(4, 'oddiy', [keng(`Заказчик: ${tomonMatn(s.mijoz)}`)]),
    qator(5, 'oddiy', [keng(`Основание: счёт на оплату № ${raqam} от ${sanaRu(s.yaratildi)}; оплата получена ${sanaRu(s.tolandi_vaqt)}.`)]),
  ];
  const { qatorlar: bosh, raqamQatori } = jadvalBoshi(6, []);
  const tana = xizmatQatori(8, s);
  const tail: KorinishQator[] = [
    qator(10, 'oddiy', [keng(q.qator)]),
    qator(11, 'oddiy', [keng('Услуги оказаны в полном объёме и в срок. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет.')]),
    qator(12, 'oddiy', [keng(`Исполнитель: ____________ ${s.bizning.direktor ?? ''}        Заказчик: ____________ ${s.mijoz.rahbar ?? ''}`)]),
  ];
  return [{ nom: 'Акт', ustunlar: UST, qatorlar: [...titul, ...bosh, ...tana, ...tail], raqamQatori }];
}

export const schetFaylNomi = (s: Schet) => `schet-${(s.raqam ?? String(s.id)).replace(/[^A-Za-z0-9-]/g, '')}.pdf`;
export const aktFaylNomi = (s: Schet) => `akt-${(s.akt_raqam ?? s.raqam ?? String(s.id)).replace(/[^A-Za-z0-9-]/g, '')}.pdf`;

async function pdfYasa(varaq: KorinishVaraq[], faylNomi: string, sarlavha: string): Promise<Uint8Array> {
  const { korinishdanPdf } = await import('../hujjat-pdf/pdf');
  return korinishdanPdf(varaq, { faylNomi, sarlavha });
}
export const schetPdf = (s: Schet) => pdfYasa(schetVaraq(s), schetFaylNomi(s), `Счёт ${s.raqam ?? s.id}`);
export const aktPdf = (s: Schet) => pdfYasa(aktVaraq(s), aktFaylNomi(s), `Акт ${s.akt_raqam ?? s.id}`);

/** Brauzerda yuklab olish. */
export function pdfYuklab(bytes: Uint8Array, faylNomi: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = faylNomi; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

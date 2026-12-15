/**
 * schet-hujjat.ts — «Счёт на оплату» (schet) va «Акт выполненных работ (оказанных услуг)» (token sotib olish, B2B).
 * YAGONA PDF dvigateli (hujjat-pdf/pdf.ts) ga beriladigan ko'rinish modeli (KorinishVaraq) QO'LDA quriladi; ikkinchi PDF kutubxonasi yo'q.
 * Rasmiy hujjatlar RUS tilida (AGENTS §2a). Paket narxi va token O'ZGARMAYDI (serverdagi schetdan AYNAN).
 * QQS (egasi: platforma QQS to'lovchisi): stavka va bayroq `narx_qqs_bilan` bizning rekvizitlar konfigidan (schetda snapshot).
 *   narx_qqs_bilan=true (ixtiyoriy): paket narxi QQS ICHIDA — QQS = narx×foiz/(100+foiz), netto = narx−QQS (qqsIchida);
 *   narx_qqs_bilan=false (STANDART, egasi 2026-12-14: e'lon qilingan narxlar QQS siz): QQS ustiga qo'shiladi (qqsBilan). Ikkalasi ham BigInt tiyin, yarim-yuqoriga yaxlitlash (float yo'q).
 * ESF (e-faktura) integratsiyasi bu yerda YO'Q (kelajak ishi).
 */
import type { KorinishKatak, KorinishQator, KorinishVaraq } from '../hujjat-yozuvchi/korinish';
import { summaSozBilan } from '../hujjat-yozuvchi/propis';
import { qqsBilan, qqsIchida, sonMatn, type QqsNarx } from '../kvitansiya/qqs';
import type { Schet, SchetTomon } from '../../api/t2-schet';

const TIL = 'ru-RU';
const USTUN_SONI = 7;
const UST = [{ c: 0, kenglik: 4 }, { c: 1, kenglik: 36 }, { c: 2, kenglik: 7 }, { c: 3, kenglik: 14 }, { c: 4, kenglik: 9 }, { c: 5, kenglik: 12 }, { c: 6, kenglik: 14 }];

const katak = (c: number, matn: string, o: Partial<KorinishKatak> = {}): KorinishKatak => ({ c, matn, son: null, qalin: false, kursiv: false, fon: null, tekis: 'left', span: 1, formula: false, ...o });
const keng = (matn: string, o: Partial<KorinishKatak> = {}): KorinishKatak => katak(0, matn, { span: USTUN_SONI, ...o });

export const sanaRu = (iso: string | null | undefined): string => (iso ? new Date(iso).toLocaleDateString(TIL, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const bor = (v: string | null | undefined, nom: string) => (v && v.trim() ? `${nom} ${v.trim()}` : '');
const tomonMatn = (t: SchetTomon): string => [t.nom, bor(t.inn, 'ИНН'), bor(t.mfo, 'МФО'), bor(t.hisob_raqam, 'р/с'), t.bank ? `в ${t.bank}` : '', t.manzil ? `адрес: ${t.manzil}` : '']
  .filter((x) => x && String(x).trim()).join(', ');
/** Faqat formatlash (BigInt tiyin orqali, float hisob yo'q). */
const son2 = (n: number | string): string => { const q = qqsBilan(n, 0); return q ? sonMatn(q.netto, TIL) : '—'; };
const som = son2;
const sonStr = (s: string): string => sonMatn(s, TIL);

/** Schetdagi QQS konfigi: bayroq bizning rekvizit snapshotidan (yo'q bo'lsa — standart: narx QQS siz, QQS ustiga). */
export const narxQqsBilanmi = (s: Schet): boolean => s.bizning?.narx_qqs_bilan === true;

/** Schet QQS taqsimoti (yagona yadro): foiz noma'lum bo'lsa null (uydirma yo'q). */
export function schetQqs(s: Schet): (QqsNarx & { ichida: boolean }) | null {
  const ichida = narxQqsBilanmi(s);
  const n = ichida ? qqsIchida(s.summa_som, s.qqs_foiz) : qqsBilan(s.summa_som, s.qqs_foiz);
  return n ? { ...n, ichida } : null;
}

/** QQS yozuvi: foiz bor bo'lsa — foiz, QQS summasi va QQS bilan jami; yo'q bo'lsa — halol «не определён». */
export function qqsYozuv(summa: number, foiz: number | null, ichida = false): { qator: string; maqsad: string; jami: string } {
  const n = ichida ? qqsIchida(summa, foiz) : qqsBilan(summa, foiz);
  if (!n) return { qator: 'Ставка НДС не определена — уточните у поставщика.', maqsad: 'Ставка НДС не определена.', jami: som(summa) };
  const f = sonStr(n.foiz);
  return {
    qator: ichida
      ? `Цена включает НДС. Сумма без НДС — ${sonStr(n.netto)} сум; НДС (${f}%) — ${sonStr(n.qqs)} сум; всего с НДС — ${sonStr(n.jami)} сум.`
      : `Цена указана без НДС. НДС (${f}%) — ${sonStr(n.qqs)} сум; всего с НДС — ${sonStr(n.jami)} сум.`,
    maqsad: ichida ? `в т.ч. НДС (${f}%) ${sonStr(n.qqs)} сум` : `НДС (${f}%) ${sonStr(n.qqs)} сум сверх цены, всего с НДС ${sonStr(n.jami)} сум`,
    jami: sonStr(n.jami),
  };
}

const qator = (r: number, turi: KorinishQator['turi'], kataklar: KorinishKatak[]): KorinishQator => ({ r, turi, kataklar });

function jadvalBoshi(r0: number): { qatorlar: KorinishQator[]; raqamQatori: number } {
  const bosh = ['№', 'Наименование', 'Кол-во', 'Сумма без НДС, сум', 'Ставка НДС', 'Сумма НДС, сум', 'Всего с НДС, сум'].map((m, i) => katak(i, m, { qalin: true, tekis: 'center', fon: 'EBEBEB' }));
  const raq = ['1', '2', '3', '4', '5', '6', '7'].map((m, i) => katak(i, m, { tekis: 'center' }));
  return { qatorlar: [qator(r0, 'sarlavha', bosh), qator(r0 + 1, 'sarlavha', raq)], raqamQatori: r0 + 1 };
}

function xizmatNomi(s: Schet): string { return `Информационно-вычислительные услуги платформы QURAI: ${s.paket_nom} (${son2(s.token)} токенов), пакет`; }

/** Xizmat qatori + jami qatori + summa so'z bilan. Jami = QQS bilan to'lanadigan summa. */
function xizmatQatori(r: number, s: Schet): { qatorlar: KorinishQator[]; jami: string } {
  const n = schetQqs(s);
  const netto = n ? n.netto : String(s.summa_som);
  const jami = n ? n.jami : String(s.summa_som);
  const o = { tekis: 'right' as const };
  const qatorlar = [
    qator(r, 'oddiy', [
      katak(0, '1', { tekis: 'center' }), katak(1, xizmatNomi(s)), katak(2, '1', o),
      katak(3, son2(netto), { ...o, son: Number(netto) }),
      katak(4, n ? `${sonStr(n.foiz)}%` : '—', o),
      katak(5, n ? sonStr(n.qqs) : '—', { ...o, son: n ? Number(n.qqs) : null }),
      katak(6, son2(jami), { ...o, son: Number(jami) }),
    ]),
    qator(r + 1, 'jami', [katak(0, 'Всего к оплате (с НДС):', { span: 6, qalin: true, tekis: 'right' }), katak(6, son2(jami), { qalin: true, tekis: 'right', son: Number(jami) })]),
    qator(r + 2, 'oddiy', [keng(`Сумма прописью: ${summaSozBilan(Number(jami))}`, { kursiv: true })]),
  ];
  return { qatorlar, jami };
}

/** «Счёт на оплату» — to'lov maqsadida schet raqami va QQS bor. Rekvizitlar schetdagi snapshotdan (keyin o'zgarmaydi). */
export function schetVaraq(s: Schet): KorinishVaraq[] {
  const raqam = s.raqam ?? `№${s.id}`;
  const q = qqsYozuv(Number(s.summa_som), s.qqs_foiz, narxQqsBilanmi(s));
  const maqsad = `Оплата за информационно-вычислительные услуги платформы QURAI (${s.paket_nom}) по счёту № ${raqam} от ${sanaRu(s.yaratildi)}. ${q.maqsad}.`;
  const titul: KorinishQator[] = [
    qator(1, 'sarlavha', [keng(`Счёт на оплату № ${raqam} от ${sanaRu(s.yaratildi)}`, { qalin: true, tekis: 'center' })]),
    qator(2, 'oddiy', [keng(`Поставщик: ${tomonMatn(s.bizning)}`)]),
    qator(3, 'oddiy', [keng(`Покупатель: ${tomonMatn(s.mijoz)}`)]),
    qator(4, 'oddiy', [keng(`Назначение платежа: ${maqsad}`)]),
  ];
  const { qatorlar: bosh, raqamQatori } = jadvalBoshi(5);
  const { qatorlar: tana } = xizmatQatori(7, s);
  const tail: KorinishQator[] = [
    qator(10, 'oddiy', [keng(q.qator)]),
    qator(11, 'oddiy', [keng(`Оплата производится банковским переводом на расчётный счёт Поставщика. Токены зачисляются на баланс Покупателя после поступления оплаты. Счёт действителен 10 банковских дней.`)]),
    qator(12, 'oddiy', [keng(`Директор: ____________ ${s.bizning.direktor ?? ''}`)]),
  ];
  return [{ nom: 'Счёт', ustunlar: UST, qatorlar: [...titul, ...bosh, ...tana, ...tail], raqamQatori }];
}

/** «Акт выполненных работ (оказанных услуг)» — FAQAT to'langan schet uchun (buxgalter uchun oddiy akt; ESF yo'q). */
export function aktVaraq(s: Schet): KorinishVaraq[] {
  if (s.holat !== 'tolandi') throw new Error('AKT_FAQAT_TOLANGAN');
  const raqam = s.raqam ?? `№${s.id}`;
  const aktRaqam = s.akt_raqam ?? `A-${raqam}`;
  const q = qqsYozuv(Number(s.summa_som), s.qqs_foiz, narxQqsBilanmi(s));
  const titul: KorinishQator[] = [
    qator(1, 'sarlavha', [keng(`Акт № ${aktRaqam} от ${sanaRu(s.tolandi_vaqt)}`, { qalin: true, tekis: 'center' })]),
    qator(2, 'sarlavha', [keng('выполненных работ (оказанных услуг)', { tekis: 'center' })]),
    qator(3, 'oddiy', [keng(`Исполнитель: ${tomonMatn(s.bizning)}`)]),
    qator(4, 'oddiy', [keng(`Заказчик: ${tomonMatn(s.mijoz)}`)]),
    qator(5, 'oddiy', [keng(`Основание: счёт на оплату № ${raqam} от ${sanaRu(s.yaratildi)}; оплата получена ${sanaRu(s.tolandi_vaqt)}.`)]),
  ];
  const { qatorlar: bosh, raqamQatori } = jadvalBoshi(6);
  const { qatorlar: tana } = xizmatQatori(8, s);
  const tail: KorinishQator[] = [
    qator(11, 'oddiy', [keng(q.qator)]),
    qator(12, 'oddiy', [keng('Услуги оказаны в полном объёме и в срок. Заказчик претензий по объёму, качеству и срокам оказания услуг не имеет.')]),
    qator(13, 'oddiy', [keng(`Исполнитель: ____________ ${s.bizning.direktor ?? ''}        Заказчик: ____________ ${s.mijoz.rahbar ?? ''}`)]),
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

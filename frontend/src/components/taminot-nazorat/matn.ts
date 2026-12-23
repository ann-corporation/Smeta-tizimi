import { raqamFormatla, sanaFormatla, t } from '../../i18n/til';
import { QOIDA, type Daraja, type Sabab, type TaminotchiXulosa } from '../../lib/taminot-nazorat/hisob';

/** Xulosa kodlari -> tizim aytadigan odam tilidagi gap. Hisob lib/taminot-nazorat/hisob.ts da; bu yerda faqat matn. */
export const pul = (v: number | null | undefined) => (v == null ? t('noma’lum') : raqamFormatla(v, { maximumFractionDigits: 2 }));
export const son = (v: number | null | undefined) => (v == null ? t('noma’lum') : raqamFormatla(v, { maximumFractionDigits: 4 }));
/** Foiz: +23% / -5% / 0,4%. */
export const foiz = (v: number | null | undefined, ishora = false) => (v == null ? t('noma’lum')
  : `${ishora && v > 0 ? '+' : ''}${raqamFormatla(v, { maximumFractionDigits: Math.abs(v) < 10 ? 1 : 0 })}%`);
export const sana = (v: string) => sanaFormatla(v, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const oyNomi = (oy: string) => `${oy.slice(5)}.${oy.slice(0, 4)}`;
export const chorakNomi = (c: string) => `${c.slice(6)}-${t('chorak')} ${c.slice(0, 4)}`;

export const DARAJA: Record<Daraja, { nom: string; cl: string }> = {
  shubhali: { nom: 'Shubhali', cl: 'text-danger' }, kuzatuv: { nom: 'Kuzatuvda', cl: 'text-warn' },
  normal: { nom: 'Joyida', cl: 'text-ok' }, kam: { nom: 'Ma’lumot kam', cl: 'text-text-mute' },
};

export function sababMatni(s: Sabab): string {
  const f = foiz(s.foiz == null ? null : Math.abs(s.foiz));
  switch (s.kod) {
    case 'KAM': return t('Ma’lumot kam: narxli kirim {n} ta. Xulosa uchun kamida {k} ta kerak.', { n: s.soni ?? 0, k: QOIDA.minKirim });
    case 'OY_BOSHQA': return s.nom
      ? t('Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {nom} {narx} dan bergan.', { f, nom: s.nom, narx: pul(s.narx) })
      : t('Oxirgi kirim shu oydagi boshqa ta’minotchilardan {f} qimmat: {narx} dan berilgan.', { f, narx: pul(s.narx) });
    case 'MEDIANA': return t('Oxirgi kirim narxi 12 oylik o‘rta narxdan ham {f} yuqori.', { f });
    case 'MEDIANA_YOLGIZ': return t('Oxirgi kirim narxi 12 oylik o‘rta narxdan {f} yuqori, shu oyda solishtirishga boshqa ta’minotchi yo‘q.', { f });
    case 'OLDINGI_KIRIM': return t('Narx oldingi kirimga nisbatan {f} oshgan.', { f });
    case 'BOZOR': return t('Narx bozor bilan birga ko‘tarilgan: {n} ta ta’minotchining hammasida o‘sish, o‘rtacha {f}.', { n: s.soni ?? 0, f });
    case 'BOSHQALAR_HAM': return t('Narx 12 oylik o‘rta narxdan {f} yuqori, lekin shu oyda boshqa ta’minotchilar ham shu atrofda sotgan.', { f });
    case 'OLDINGI': return t('Oldingi {n} ta kirim o‘sha oydagi boshqa ta’minotchilardan {f} va undan ko‘p qimmat olingan.', { n: s.soni ?? 0, f });
    case 'SMETA': return t('Oxirgi kirim narxi smeta narxidan {f} yuqori.', { f });
    case 'XATO': return t('Narx odatdagidan {n} barobar katta — yozishda xato bo‘lishi ham mumkin, hujjatni tekshiring.', { n: s.soni ?? 0 });
    case 'ODATDA': return (s.foiz ?? 0) < -QOIDA.kuzatuvFoiz ? t('Oxirgi narx odatdagidan {f} arzon.', { f }) : t('Oxirgi narx odatdagi chegarada.');
  }
}

export const taminotchiMatni = (x: TaminotchiXulosa, farq: number | null, qimmat: number, jami: number): string => {
  const f = foiz(farq == null ? null : Math.abs(farq));
  switch (x.kod) {
    case 'SOLISHTIRIB_BOLMAYDI': return t('Solishtirib bo‘lmaydi: shu oyda boshqa ta’minotchi ham bergan kirimlar kam.');
    case 'MUNTAZAM_QIMMAT': return t('Muntazam qimmat: {j} ta kirimdan {q} tasi boshqalardan qimmat, o‘rtacha {f}.', { j: jami, q: qimmat, f });
    case 'BIROZ_QIMMAT': return t('Boshqalardan biroz qimmat: o‘rtacha {f}.', { f });
    case 'ARZON': return t('Boshqalardan arzon: o‘rtacha {f}.', { f });
    case 'ODATDA': return t('Narxlari boshqalar bilan bir xil darajada.');
  }
};

export const qoidaQatorlari = (): string[] => [
  t('Kirim narxi shu oyda boshqa ta’minotchilar bergan o‘rta narx (mediana) bilan solishtiriladi: {a}% dan — kuzatuv, {b}% dan — shubhali.', { a: QOIDA.kuzatuvFoiz, b: QOIDA.shubhaFoiz }),
  t('Shu oyda boshqa ta’minotchi bo‘lmasa, oxirgi 12 oylik mediana bilan: {a}% dan — kuzatuv, {b}% dan — shubhali.', { a: QOIDA.shubhaFoiz, b: QOIDA.yolgizShubhaFoiz }),
  t('Hamma ta’minotchida narx birga oshgan bo‘lsa — bu bozor, hech kim ayblanmaydi.'),
  t('Smeta narxidan {b}% va undan yuqori bo‘lsa — kuzatuv.', { b: QOIDA.shubhaFoiz }),
  t('Bu statistik belgi, isbot emas: sifat, yetkazib berish va to‘lov sharti farq qilishi mumkin. Qarordan oldin hujjatni ko‘ring.'),
];

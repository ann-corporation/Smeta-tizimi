/**
 * svodniy-raschet/eksport.ts — «СВОДНЫЙ СМЕТНЫЙ РАСЧЁТ СТОИМОСТИ СТРОИТЕЛЬСТВА» .xlsx (hujjat dvigateli: RasmiyVaraq + rasmiyKitob).
 * Hujjat matni RUS tilida. Sonlar `ssrHisobla` natijasidan olinadi (ekran bilan bir xil); yig'indi kataklari formula + keshlangan qiymat.
 * Noma'lum — bo'sh katak (0 emas) va «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» ro'yxatida.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type Qiymat, type RasmiyUstun } from '../hujjat-yozuvchi';
import { bugunSana } from '../hujjat-yozuvchi/fayl-nomi';
import { sumRefs } from '../hujjat-yozuvchi/formula';
import { qqsFormulasi } from '../hisob-yadro';
import { ASOS_NOMI, type SsrBand, type SsrNatija, type SsrYetishmaydi } from './hisob';

export type SsrSarlavha = { raqam?: string | null; sana?: string | null; obyekt?: string | null; zakazchik?: string | null; pudratchi?: string | null; shartnoma?: string | null };
export type SsrFayl = { bytes: Uint8Array; faylNomi: string; yacheykalar: number };

const SUMMA_USTUNI = 7;
const sanaRu = (iso?: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('.') : null);
const bosh = (v?: string | null) => (v && v.trim() ? v.trim() : null);
const foizMatn = (x: number) => String(x).replace('.', ',');
const ustun = (sarlavha: string, kenglik: number, tur: RasmiyUstun['tur'] = 'matn', guruh?: string): RasmiyUstun => ({ sarlavha, kenglik, tur, ...(guruh ? { guruh } : {}) });

/** Hujjatdagi «ПОЗИЦИИ, ТРЕБУЮЩИЕ ВНИМАНИЯ» matni (ekrandagi «to'ldirilmagan» ro'yxati bilan bir xil bandlar). */
export function yetishmaydiRu(y: SsrYetishmaydi): { nom: string; sabab: string } {
  switch (y.kod) {
    case 'obyekt_yoq': return { nom: 'Объекты', sabab: 'не выбран ни один объект' };
    case 'obyekt_summa_yoq': return { nom: `Объект «${y.nom}»`, sabab: 'сметная стоимость не рассчитана — итоги по главе и ниже не заполнены' };
    case 'narxsiz': return { nom: `Объект «${y.nom}»`, sabab: `${y.son} строк сметы без цены — сумма неполная` };
    case 'bob_kiritilmagan': return { nom: y.nom, sabab: 'процент или сумма не введены — в итоги не включена' };
    case 'qqs_yoq': return { nom: 'НДС', sabab: 'ставка НДС не определена — НДС и «Всего» не рассчитаны' };
    case 'qqs_har_xil': return { nom: 'НДС', sabab: `ставки НДС в сметах различаются (${y.nom}) — НДС и «Всего» не рассчитаны` };
  }
}

export function ssrYoz(n: SsrNatija, s: SsrSarlavha = {}): SsrFayl {
  const v = new RasmiyVaraq({
    nom: 'ССР', kattaHarf: false, yonalish: 'landscape', muzlatUstun: 3,
    sarlavha: 'СВОДНЫЙ СМЕТНЫЙ РАСЧЁТ СТОИМОСТИ СТРОИТЕЛЬСТВА',
    ostSarlavha: ['(в сумах, без НДС; стоимость объектов — по действующим версиям смет, с накладными расходами; НДС показан отдельно)'],
    titul: [
      ['№:', bosh(s.raqam)], ['Дата:', sanaRu(s.sana)], ['Стройка (объект):', bosh(s.obyekt)],
      ['Заказчик:', bosh(s.zakazchik)], ['Подрядчик:', bosh(s.pudratchi)], ['Договор подряда:', bosh(s.shartnoma)],
    ],
    ustunlar: [
      ustun('№ п/п', 6, 'tartib'), ustun('Номера смет и расчётов', 14, 'kod'), ustun('Наименование глав, объектов, работ и затрат', 50),
      ustun('Строительные работы', 16, 'pul', 'Сметная стоимость, сум'), ustun('Монтажные работы', 16, 'pul', 'Сметная стоимость, сум'),
      ustun('Оборудование, мебель, инвентарь', 16, 'pul', 'Сметная стоимость, сум'), ustun('Прочие затраты', 16, 'pul', 'Сметная стоимость, сум'),
      ustun('Всего', 20, 'pul', 'Сметная стоимость, сум'),
    ],
  });
  const H = v.harf(SUMMA_USTUNI);
  const qator = (tur: 'oddiy' | 'jami' | 'vsego', nom: string, summa: number | null, formula: string | null, tartib: number | null = null, smeta: string | null = null): number => {
    const katak: Qiymat = summa == null ? null : formula ? { f: formula, v: summa } : summa;
    return v.qator(tur, [tartib, smeta, nom, null, null, null, null, katak]);
  };
  const ref = (r: number) => `${H}${r}`;
  /** Ma'lum (null emas) yig'indi kataklarining formulasi. */
  const yigindi = (qatorlar: ReadonlyArray<number | null>): string | null => { const q = qatorlar.filter((x): x is number => x != null); return q.length ? sumRefs(H, q) : null; };

  let tartib = 0;
  const bobJami: Array<number | null> = [];
  for (const b of n.boblar) {
    v.bolim(`Глава ${b.raqam}. ${b.nom}`);
    const obyektQ: number[] = [];
    for (const q of b.qatorlar) obyektQ.push(qator('oddiy', q.nom, q.ustamali, null, ++tartib, q.smetaRaqam || null));
    const known = b.qatorlar.map((q, i) => (q.ustamali == null ? null : obyektQ[i]));
    bobJami.push(b.qatorlar.length && b.jami != null ? qator('jami', `Итого по главе ${b.raqam}`, b.jami, yigindi(known)) : qator('jami', `Итого по главе ${b.raqam}`, null, null));
  }
  const rJ17 = qator('jami', 'Итого по главам 1–7', n.itogo17, n.itogo17 == null ? null : yigindi(bobJami.map((r, i) => (n.boblar[i].qatorlar.length && n.boblar[i].jami != null ? r : null))));

  /** 8–12 boblar va zaxira qatori: foiz bo'lsa — formula `ROUND(asos×%/100,2)`, summa bo'lsa — kiritilgan son. */
  const band = (b: SsrBand, asosQator: number | null, nomOld: string): number => {
    const foiz = b.rejim === 'foiz' && b.qiymat != null ? ` (${foizMatn(b.qiymat)} % от ${ASOS_NOMI[b.asos]})` : '';
    const formula = b.holat === 'hisoblandi' && b.rejim === 'foiz' && asosQator != null ? qqsFormulasi(ref(asosQator), b.qiymat as number) : null;
    return qator('oddiy', `${nomOld}${foiz}`, b.summa, formula);
  };
  const itogo = (nom: string, summa: number | null, qatorlar: ReadonlyArray<number | null>) => qator('jami', nom, summa, summa == null ? null : yigindi(qatorlar));
  const b = (x: SsrBand, r: number): number | null => (x.holat === 'hisoblandi' ? r : null);

  const r8 = band(n.band8, rJ17, `Глава 8. ${n.band8.nom}`);
  const rJ18 = itogo('Итого по главам 1–8', n.itogo18, [rJ17, b(n.band8, r8)]);
  const r9 = band(n.band9, rJ18, `Глава 9. ${n.band9.nom}`);
  const rJ19 = itogo('Итого по главам 1–9', n.itogo19, [rJ18, b(n.band9, r9)]);
  const r10 = band(n.band10, rJ19, `Глава 10. ${n.band10.nom}`);
  const r11 = band(n.band11, rJ19, `Глава 11. ${n.band11.nom}`);
  const r12 = band(n.band12, rJ19, `Глава 12. ${n.band12.nom}`);
  const rJ112 = itogo('Итого по главам 1–12', n.itogo112, [rJ19, b(n.band10, r10), b(n.band11, r11), b(n.band12, r12)]);
  const rZ = band(n.zaxira, rJ112, n.zaxira.nom);
  const rJZ = itogo('Итого с резервом', n.itogoZaxira, [rJ112, b(n.zaxira, rZ)]);
  const rQ = qator('oddiy', n.qqsFoiz != null ? `НДС (${foizMatn(n.qqsFoiz)} %)` : 'НДС', n.qqs, n.qqs != null && n.qqsFoiz != null ? qqsFormulasi(ref(rJZ), n.qqsFoiz) : null);
  qator('vsego', 'Всего по сводному сметному расчёту', n.vsego, n.vsego == null ? null : `${ref(rJZ)}+${ref(rQ)}`);

  v.bosh();
  v.izoh('Графы 4–7 не заполнены: в данных смет разбивка стоимости на строительные, монтажные работы и оборудование не ведётся; стоимость объектов и затрат указана в графе «Всего».');
  v.diqqat(n.toldirilmagan.map(yetishmaydiRu));
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ', 'ЗАКАЗЧИК'], { zakazchik: s.zakazchik ?? undefined, pudratchi: s.pudratchi ?? undefined }));
  const kitob = rasmiyKitob([v]);
  return { bytes: kitob.bytes, yacheykalar: kitob.yacheykalar, faylNomi: hujjatFaylNomi({ obyekt: s.obyekt ?? undefined, hujjat: 'ССР', davr: s.sana ?? bugunSana() }) };
}

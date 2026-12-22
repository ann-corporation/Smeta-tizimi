/**
 * Soliq: QQS bo'yicha davr xulosasi (sotuv va xarid reestrlari, schyot-faktura ro'yxati, QQS 12% alohida) — Excel.
 * FAQAT hisobotga tayyorlash uchun; soliq organiga TOPSHIRILMAYDI (Didox/soliq.uz ulanmagan).
 * Reestr jami jurnal (provodkalar) bilan solishtiriladi: farq yashirilmaydi, ko'rsatiladi. Yangi QQS formulasi yo'q: `qqsSumma` (hisob-yadro).
 */
import type { BuxNds, BuxProvodka } from '../../../api/t2-bux-hisob';
import { RasmiyVaraq, bugunSana, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type Qiymat } from '../../hujjat-yozuvchi';
import { sumRefs } from '../../hujjat-yozuvchi/formula';
import { NDS_SUKUT_FOIZ, qqsSumma } from '../../hisob-yadro';
import { tiyinOl, tiyinSonga, tiyinYigindi } from './tiyin';

export type NdsQ = { sana: string; hujjat: string | null; manba: string; kontragent: string | null; inn: string | null; shartnoma: string | null; asos: bigint; nds: bigint; jami: bigint; stavkaOgoh: boolean };
export type NdsReestr = { qatorlar: NdsQ[]; asos: bigint; nds: bigint; jami: bigint };
export type SverkaQ = { nom: string; reestr: bigint; jurnal: bigint; farq: bigint };
export type SoliqModel = { dan: string; gacha: string; sotuv: NdsReestr; xarid: NdsReestr; sverka: SverkaQ[]; noaniq: number; stavkaOgohSoni: number; farqSoni: number };

const SOTUV_MANBA = ['forma3'];
const XARID_MANBA = ['ombor_kirim', 'qarz_yetkazish', 'qarz_ish'];

function reestr(q: BuxNds['sotuv'], hisob: { noaniq: number }): NdsReestr {
  const qatorlar: NdsQ[] = [];
  for (const x of q) {
    const a = tiyinOl(x.asos); const n = tiyinOl(x.nds); const j = tiyinOl(x.jami);
    if (a == null || n == null || j == null) { hisob.noaniq++; continue; }
    const kutilgan = tiyinOl(qqsSumma(x.asos, NDS_SUKUT_FOIZ));
    qatorlar.push({ sana: x.sana.slice(0, 10), hujjat: x.hujjat, manba: x.manba_tur, kontragent: x.kontragent, inn: x.inn, shartnoma: x.shartnoma_raqam, asos: a, nds: n, jami: j,
      // QQS 12% dan farq qilsa (yoki QQS ajratilmagan) — faqat BELGI; summa o'zgartirilmaydi.
      stavkaOgoh: a !== 0n && kutilgan != null && kutilgan !== n });
  }
  return { qatorlar, asos: tiyinYigindi(qatorlar.map((x) => x.asos)), nds: tiyinYigindi(qatorlar.map((x) => x.nds)), jami: tiyinYigindi(qatorlar.map((x) => x.jami)) };
}

function jurnalYigindi(j: ReadonlyArray<BuxProvodka>, manba: string[], qism: string[], hisob: { noaniq: number }): bigint {
  let t = 0n;
  for (const p of j) {
    if (!manba.includes(p.manba_tur) || !qism.includes(p.qism)) continue;
    const c = tiyinOl(p.summa);
    if (c == null) hisob.noaniq++; else t += c;
  }
  return t;
}

export function soliqModel(p: { nds: BuxNds; jurnal: ReadonlyArray<BuxProvodka>; dan: string; gacha: string }): SoliqModel {
  const h = { noaniq: 0 };
  const sotuv = reestr(p.nds.sotuv, h); const xarid = reestr(p.nds.xarid, h);
  const j = (manba: string[], qism: string[]) => jurnalYigindi(p.jurnal, manba, qism, h);
  const sv = (nom: string, reestrT: bigint, jurnalT: bigint): SverkaQ => ({ nom, reestr: reestrT, jurnal: jurnalT, farq: reestrT - jurnalT });
  const sverka = [
    sv('Продажи: сумма без НДС', sotuv.asos, j(SOTUV_MANBA, ['asosiy'])),
    sv('Продажи: НДС', sotuv.nds, j(SOTUV_MANBA, ['nds_sotuv'])),
    sv('Покупки: сумма без НДС', xarid.asos, j(XARID_MANBA, ['asosiy'])),
    sv('Покупки: НДС', xarid.nds, j(XARID_MANBA, ['nds_xarid'])),
  ];
  return { dan: p.dan, gacha: p.gacha, sotuv, xarid, sverka, noaniq: h.noaniq,
    stavkaOgohSoni: [...sotuv.qatorlar, ...xarid.qatorlar].filter((x) => x.stavkaOgoh).length, farqSoni: sverka.filter((x) => x.farq !== 0n).length };
}

const ddmmyyyy = (s: string) => s.slice(0, 10).split('-').reverse().join('.');

function reestrVaraq(nom: string, sarlavha: string, r: NdsReestr, m: SoliqModel, kompaniya: string | null): RasmiyVaraq {
  const v = new RasmiyVaraq({
    nom, kattaHarf: false, sarlavha,
    ostSarlavha: [`за период с ${ddmmyyyy(m.dan)} по ${ddmmyyyy(m.gacha)}`,
      'Сводка для подготовки отчётности по НДС. Не является декларацией и никуда не подаётся; ставка НДС — 12%, строки с иной суммой НДС помечены.'],
    titul: [['Организация:', kompaniya], ['Дата составления:', ddmmyyyy(bugunSana())]],
    ustunlar: [
      { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
      { sarlavha: 'Дата', kenglik: 12, tur: 'kod' },
      { sarlavha: 'Счёт-фактура / документ', kenglik: 30, tur: 'matn' },
      { sarlavha: 'Контрагент', kenglik: 30, tur: 'matn' },
      { sarlavha: 'ИНН', kenglik: 14, tur: 'kod' },
      { sarlavha: 'Договор', kenglik: 14, tur: 'kod' },
      { sarlavha: 'Сумма без НДС', kenglik: 18, tur: 'pul' },
      { sarlavha: 'НДС 12%', kenglik: 16, tur: 'pul' },
      { sarlavha: 'Сумма с НДС', kenglik: 18, tur: 'pul' },
      { sarlavha: 'Примечание', kenglik: 26, tur: 'matn' },
    ],
    yonalish: 'landscape',
  });
  const bosh = v.r;
  r.qatorlar.forEach((x, i) => v.qator('oddiy', () => [i + 1, ddmmyyyy(x.sana), x.hujjat, x.kontragent, x.inn, x.shartnoma, tiyinSonga(x.asos), tiyinSonga(x.nds), tiyinSonga(x.jami),
    x.stavkaOgoh ? 'НДС не равен 12% от суммы без НДС' : null] as Qiymat[]));
  const oxir = v.r - 1;
  const bor = r.qatorlar.length > 0;
  const f = (harf: string, c: bigint): Qiymat => (bor ? { f: sumRefs(harf, Array.from({ length: oxir - bosh + 1 }, (_, i) => bosh + i)), v: tiyinSonga(c) } : 0);
  v.qator('jami', () => [null, null, 'ИТОГО', null, null, null, f('G', r.asos), f('H', r.nds), f('I', r.jami), null] as Qiymat[]);
  v.imzo(imzoTomonlari(['СОСТАВИЛ', 'ПРОВЕРИЛ']));
  return v;
}

/** Excel: «Продажи», «Покупки», «Сверка с журналом». */
export function soliqExcel(m: SoliqModel, kompaniya: string | null): { bytes: Uint8Array; faylNomi: string } {
  const s = reestrVaraq('Продажи', 'РЕЕСТР ПРОДАЖ (счета-фактуры, НДС 12%)', m.sotuv, m, kompaniya);
  const x = reestrVaraq('Покупки', 'РЕЕСТР ПОКУПОК (НДС к зачёту)', m.xarid, m, kompaniya);
 const sv = new RasmiyVaraq({
    nom: 'Сверка с журналом', kattaHarf: false, sarlavha: 'СВЕРКА РЕЕСТРОВ НДС С ЖУРНАЛОМ ПРОВОДОК',
    ostSarlavha: [`за период с ${ddmmyyyy(m.dan)} по ${ddmmyyyy(m.gacha)}`, 'Разница = реестр − журнал. Ненулевая разница не скрывается: её нужно объяснить до сдачи отчётности.'],
    titul: [['Организация:', kompaniya], ['Дата составления:', ddmmyyyy(bugunSana())]],
    ustunlar: [
      { sarlavha: 'Показатель', kenglik: 36, tur: 'matn' },
      { sarlavha: 'Реестр', kenglik: 20, tur: 'pul' },
      { sarlavha: 'Журнал проводок', kenglik: 20, tur: 'pul' },
      { sarlavha: 'Разница', kenglik: 20, tur: 'pul' },
    ],
    yonalish: 'portrait',
  });
  for (const q of m.sverka) sv.qator('oddiy', (r) => [q.nom, tiyinSonga(q.reestr), tiyinSonga(q.jurnal), { f: `B${r}-C${r}`, v: tiyinSonga(q.farq) }] as Qiymat[]);
  const { bytes } = rasmiyKitob([s, x, sv]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: kompaniya, hujjat: 'НДС_РЕЕСТРЫ', davr: `${m.dan}_${m.gacha}` }) };
}

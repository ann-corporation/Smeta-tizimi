/**
 * ombor-hujjat/eksport.ts — М-4, М-11, М-15, акт списания, заказ поставщику, заявка на материалы: rasmiy rus shakli (RasmiyVaraq).
 * Faqat `OmborHujjatModeli` dan quriladi (model.ts): raqam/sana YOZUVDAN, bo'sh qiymat — chiziq, pul — hisob-yadro keshi + jonli formula.
 */
import { RasmiyVaraq, hujjatFaylNomi, imzoTomonlari, rasmiyKitob, type ImzoNomlar, type RasmiyUstun } from '../hujjat-yozuvchi';
import { qqsFormulasi } from '../hisob-yadro';
import { sanaRu, type OmborHujjatModeli, type OmborHujjatTuri } from './model';

export const HUJJAT_SARLAVHA: Record<OmborHujjatTuri, { sarlavha: string; qisqa: string; varaq: string }> = {
  m4: { sarlavha: 'ПРИХОДНЫЙ ОРДЕР (ФОРМА № М-4)', qisqa: 'Приходный ордер М-4', varaq: 'М-4' },
  m11: { sarlavha: 'ТРЕБОВАНИЕ-НАКЛАДНАЯ (ФОРМА № М-11)', qisqa: 'Требование-накладная М-11', varaq: 'М-11' },
  m15: { sarlavha: 'НАКЛАДНАЯ НА ОТПУСК МАТЕРИАЛОВ НА СТОРОНУ (ФОРМА № М-15)', qisqa: 'Накладная М-15', varaq: 'М-15' },
  spisaniya_akti: { sarlavha: 'АКТ НА СПИСАНИЕ МАТЕРИАЛОВ', qisqa: 'Акт списания материалов', varaq: 'Акт списания' },
  buyurtma: { sarlavha: 'ЗАКАЗ ПОСТАВЩИКУ', qisqa: 'Заказ поставщику', varaq: 'Заказ' },
  zayavka: { sarlavha: 'ЗАЯВКА НА МАТЕРИАЛЫ', qisqa: 'Заявка на материалы', varaq: 'Заявка' },
};

const USTUN_PULLI: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Наименование материала', kenglik: 52, tur: 'matn' },
  { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
  { sarlavha: 'Количество', kenglik: 14, tur: 'hajm' },
  { sarlavha: 'Цена, сум (без НДС)', kenglik: 18, tur: 'narx' },
  { sarlavha: 'Сумма, сум (без НДС)', kenglik: 20, tur: 'pul' },
];
const USTUN_MIQDOR: RasmiyUstun[] = [
  { sarlavha: '№ п/п', kenglik: 6, tur: 'tartib' },
  { sarlavha: 'Наименование материала', kenglik: 52, tur: 'matn' },
  { sarlavha: 'Ед. изм.', kenglik: 10, tur: 'birlik' },
  { sarlavha: 'Количество', kenglik: 14, tur: 'hajm' },
  { sarlavha: 'Примечание', kenglik: 40, tur: 'matn' },
];

const bosh = (x: string | null | undefined): string | null => (x == null || x === '' ? null : x);

export function ombordaHujjatXlsx(m: OmborHujjatModeli, imzo: ImzoNomlar = {}): { bytes: Uint8Array; faylNomi: string } {
  const h = HUJJAT_SARLAVHA[m.tur];
  const sana = sanaRu(m.sana);
  const v = new RasmiyVaraq({
    nom: h.varaq,
    kattaHarf: false,
    sarlavha: h.sarlavha,
    ostSarlavha: [`№ ${m.raqam} · ${sana ? `от ${sana}` : 'от «____» ____________ 20__ г.'}`],
    titul: [...m.titul.map(([a, b]) => [a, b] as const), ['Дата составления:', sana]],
    ustunlar: m.pulli ? USTUN_PULLI : USTUN_MIQDOR,
    yonalish: 'portrait',
  });

  const boshQator = v.r;
  for (const q of m.qatorlar) {
    if (m.pulli) {
      v.qator('ish', (r) => [
        q.tartib, bosh(q.nom), q.birlik, q.miqdor, q.narx,
        { f: `IF(OR(D${r}="",E${r}=""),"",ROUND(D${r}*E${r},2))`, v: q.summa ?? '' },
      ]);
    } else {
      v.qator('ish', () => [q.tartib, bosh(q.nom), q.birlik, q.miqdor, bosh(q.izoh)]);
    }
  }
  const oxirQator = v.r - 1;

  if (m.pulli) {
    const toliq = m.qatorlar.length > 0 && m.narxsizSoni === 0;
    // Jami faqat HAMMA narx ma'lum bo'lsa; aks holda bo'sh (qisman yig'indi — noto'g'ri «jami», NULL ≠ 0).
    const jamiR = v.qator('jami', () => [null, 'ИТОГО (без НДС)', null, null, null,
      toliq ? { f: `SUM(F${boshQator}:F${oxirQator})`, v: m.summaJami ?? '' } : '']);
    if (toliq && m.qqsFoiz != null && m.qqs != null && m.jamiQqsBilan != null) {
      const qqsR = v.qator('jami', () => [null, `НДС ${m.qqsFoiz}%`, null, null, null, { f: qqsFormulasi(`F${jamiR}`, m.qqsFoiz as number), v: m.qqs }]);
      v.qator('vsego', () => [null, 'ВСЕГО с НДС', null, null, null, { f: `F${jamiR}+F${qqsR}`, v: m.jamiQqsBilan as number }]);
    }
    v.narxsizOgoh(m.narxsizSoni);
  }
  for (const i of m.izohlar) v.izoh(i);
  if (m.tuldirilmagan.length) v.diqqat(m.tuldirilmagan.map((t) => ({ nom: t.maydon, sabab: 'не заполнено', joy: t.qayerda })), 'НЕ ЗАПОЛНЕНО');
  v.imzo(imzoTomonlari(m.imzoRollari, imzo));

  const { bytes } = rasmiyKitob([v]);
  return { bytes, faylNomi: hujjatFaylNomi({ obyekt: m.obyektNom, hujjat: `${h.qisqa} ${m.raqam}`, davr: m.sana }) };
}

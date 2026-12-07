import { describe, expect, it } from 'vitest';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import { NormMoslash } from './norm-moslash';
import { KANON, holatBosh, kompaktla, obyektQosh } from './tajriba-indeks';
import { TajribaIndeks } from './tajriba-qidir';

// SYNTHETIC catalogue: two works with nearly the same wording (the table variants an estimator has to choose between)
const W = (id: string, code: string, name: string) =>
  ({ id, code, name, bookType: 'Е', collection: 'Е11', section: null, subsection: null, tableCode: 'T', unitCode: '100 м2 покрытия' } satisfies NormWork);
const WORKS = [
  W('1', 'Е11-01-011-1', 'Устройство покрытий из плиток керамических'),
  W('2', 'Е11-01-011-2', 'Устройство покрытий из плиток керамических на клее'),
];
const manba = { allWorks: () => WORKS, tableLabel: () => 'Покрытия', collectionTitle: () => 'Полы' };

describe('exemplar candidates in the matching pipeline', () => {
  const h = holatBosh();
  for (const o of ['o1', 'o2', 'o3']) obyektQosh(h, 'k1', o, [{ nom: 'ПОКРЫТИЕ ПОЛА ПЛИТКОЙ КЕРАМИЧЕСКОЙ', birlik: '100М2', kod: 'Е11-1-11-2', bolim: ['ПОЛЫ'] }]);
  const idx = new TajribaIndeks(kompaktla(h, KANON));
  const nm = new NormMoslash(manba);
  const q = { nom: 'Покрытие пола плиткой керамической', birlik: '100м2', bolim: ['Полы'] };

  it('a code used before for a similar wording is ranked first and the reason says how often', () => {
    const r = nm.qidir({ ...q, tajriba: idx }, 3);
    expect(r[0].d.w.code).toBe('Е11-01-011-2');
    expect(r[0].sabab).toContain('ilgari 3 ta smetada shu shifr ishlatilgan');
  });
  it('the index orders candidates but does not lift the calibrated confidence (auto decision stays evidence-only)', () => {
    const k = nm.kontekst({ ...q, tajriba: idx });
    const withIdx = nm.rerank(k, 3), bez = nm.rerank({ ...k, tajriba: undefined }, 3);
    expect(withIdx[0].z).toBeGreaterThan(withIdx[0].zAsos);
    const cur = nm.natija(withIdx).nomzodlar.find(n => n.id === withIdx[0].d.w.id);
    const ref = nm.natija(bez).nomzodlar.find(n => n.id === withIdx[0].d.w.id);
    // the confidence of a candidate is computed from its evidence without the index term (same z; the margin may differ by rank only)
    expect(withIdx[0].zAsos).toBeCloseTo(bez.find(h => h.d.w.id === withIdx[0].d.w.id)!.z, 10);
    expect(cur).toBeTruthy(); expect(ref).toBeTruthy();
  });
  it('without the index the pipeline behaves exactly as before (no reason, no boost)', () => {
    const r = nm.qidir({ ...q, tajriba: null }, 3);
    expect(r.flatMap(x => x.sabab).join(' ')).not.toContain('ilgari');
  });
  it('keeps private history out of subsequent unscoped requests on the same matcher', () => {
    expect(nm.qidir({ ...q, tajriba: idx }, 1)[0].sabab.join(' ')).toContain('ilgari 3 ta smetada');
    expect(nm.qidir(q, 3).flatMap(r => r.sabab).join(' ')).not.toContain('ilgari');
  });

  it('preserves exact opening size and installation method over a frequent near match', () => {
    const exact = W('a', 'Е11-01-011-1', 'Монтаж оконных блоков в нише: площадь проема до 2 м2');
    const near = W('b', 'Е11-01-011-2', 'Монтаж оконных блоков на стене: площадь проема до 3 м2');
    const h = holatBosh();
    for (const id of ['a', 'b', 'c']) obyektQosh(h, 'company', id, [{ nom: near.name, birlik: '100м2', kod: near.code }]);
    const history = new TajribaIndeks(kompaktla(h, KANON));
    const matcher = new NormMoslash({ ...manba, allWorks: () => [near, exact] });
    const nom = 'Монтаж оконных блоков в нише, площадь проема до 2 м2';
    expect(history.qidir({ nom, birlik: '100м2' })[0].kod).toBe('Е11-1-11-2');
    expect(matcher.qidir({ nom, birlik: '100м2', tajriba: history }, 1)[0].d.w.id).toBe('a');
  });

  it('distinguishes adjustments that reference different base variants in the same table', () => {
    const h = holatBosh();
    const nom = 'На каждый мм изменения толщины добавляется к норме 15-02-019-08';
    for (const id of ['a', 'b', 'c']) obyektQosh(h, 'company', id, [{ nom, birlik: '100м2', kod: 'Е15-02-019-12' }]);
    const history = new TajribaIndeks(kompaktla(h, KANON));
    expect(history.qidir({ nom: nom.replace('15-02-019', '15-2-19'), birlik: '100м2' })).toHaveLength(1);
    expect(history.qidir({ nom: nom.replace('-08', '-07'), birlik: '100м2' })).toEqual([]);
  });
});

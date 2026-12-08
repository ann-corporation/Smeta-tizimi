import { afterEach, expect, it, vi } from 'vitest';
import type { NormWork } from '../catalog-extraction/norm-catalog';
import { birlashtir, type AiKatalog } from './worker';
import { suhbatJavobiniTekshir } from './protokol';
import { shnqNomzodlar } from './shnq-moslash';

afterEach(() => vi.unstubAllGlobals());
const row = (id: string, code: string, name: string, unitCode = '100 М3'): NormWork =>
  ({ id, code, name, unitCode, collection: 'E06', section: null, subsection: null, tableCode: null });
const catalog = (rows: NormWork[]): AiKatalog => ({
  manifest: { revision: 'synthetic' }, allWorks: () => rows, search: () => ({ rows: [], total: 0 }),
  tableLabel: () => null, load: async () => {}, detail: () => { throw new Error('not used'); },
  unit: code => code ? { text: code, base: code.endsWith('М3') ? 'м3' : 'м2', scale: '100', observations: 1, status: 'OBSERVED', variants: [] } : null,
});
const intent = (unit = 'м3') => birlashtir([], suhbatJavobiniTekshir({ ishlar: [{
  id: 'w1', bolim: 'Fundament', tavsif: 'Устройство бетонной подготовки под фундамент', qidiruv: ['бетонная подготовка'], birlik: unit,
}] }).ishlar)[0];
const cite = (table: string, page: number) => ({ jadval_kod: table, norma_kod: 'SHNQ-TEST', sahifa_pdf: page, sha256: 'b'.repeat(64) });

it('ranks eligible variants before limiting the list and preserves the citation for the selected table', async () => {
  const early = Array.from({ length: 11 }, (_, i) => row('EARLY' + i, `E06-01-001-${i + 1}`, 'УСТАНОВКА ЖЕЛЕЗОБЕТОННЫХ БЛОКОВ'));
  const correct = row('target', 'E06-01-002-14', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ ПОД ФУНДАМЕНТ');
  const wrongUnit = row('wrong-unit', 'E06-01-002-15', correct.name!, '100 М2');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true, natijalar: [cite('06-01-001', 7), cite('06-01-002', 9)] })));
  const picked = await shnqNomzodlar(catalog([...early, correct, wrongUnit]), 17, intent(), [], new AbortController().signal);
  expect(picked[0]).toMatchObject({ id: 'target', shnq: { table: '06-01-002', page: 9 } });
  expect(picked).toHaveLength(8);
  expect(picked.some(c => c.id === 'wrong-unit')).toBe(false);
});

it('shares one network lookup for equal phrases while applying each line’s own unit', async () => {
  const fetchMock = vi.fn(async () => Response.json({ ok: true, natijalar: [cite('06-01-001', 7)] }));
  vi.stubGlobal('fetch', fetchMock);
  const name = 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ';
  const source = catalog([row('volume', 'E06-01-001-1', name), row('area', 'E06-01-001-2', name, '100 М2')]);
  const cache = new Map<string, Promise<unknown[]>>();
  const signal = new AbortController().signal;
  const [volume, area] = await Promise.all([
    shnqNomzodlar(source, 17, intent('м3'), [], signal, cache),
    shnqNomzodlar(source, 17, intent('м2'), [], signal, cache),
  ]);
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(volume.map(w => w.id)).toEqual(['volume']);
  expect(area.map(w => w.id)).toEqual(['area']);
});

it('does not treat a cited work variant as a table heading', async () => {
  const source = catalog([row('volume', 'E06-01-001-1', 'УСТРОЙСТВО БЕТОННОЙ ПОДГОТОВКИ')]);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true, natijalar: [{
    ...cite('', 7), iqtibos: 'Таблица 06-01-001 – 2',
  }] })));
  expect(await shnqNomzodlar(source, 17, intent(), [], new AbortController().signal)).toEqual([]);
});

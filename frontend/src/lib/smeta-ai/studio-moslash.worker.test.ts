// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import type { MoslashKirish, MoslashPaket } from './studio-moslash-fonda';
import { holatBosh, kompaktla, obyektQosh } from './tajriba-indeks';
import { paketla } from './tajriba-paket';

const work = (id: string, name: string) => ({
  id, code: 'Е11-01-011-' + id, name, bookType: 'Е', collection: 'Е11', section: null, subsection: null, tableCode: 'T', unitCode: '100м2',
});
const catalog: MoslashPaket = {
  kompaniyaId: 17,
  works: [work('1', 'Устройство покрытий из плиток керамических'), work('2', 'Устройство покрытий из плиток керамических на клее')],
  tables: ['Покрытия', 'Покрытия'], titles: new Map([['Е11', 'Полы']]), units: new Map(), basis: null,
};
const wording = 'Покрытие пола плиткой керамической';
const query = { id: 1, ishlar: [{ qidiruv: [wording], birlik: '100м2', bolim: 'Полы' }], qoshni: [], xotira: null } satisfies MoslashKirish;

async function openWorker() {
  vi.resetModules();
  const channel = { onmessage: async (_event: { data: MoslashKirish }) => undefined as void, postMessage: vi.fn() };
  vi.stubGlobal('self', channel);
  await import('./studio-moslash.worker');
  await channel.onmessage({ data: { paket: catalog } });
  return channel;
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it.each([[17, '2'], [18, '1']] as const)('checks company scope %s on the first search even while the global layer is pending', async (companyId, expected) => {
  const state = holatBosh();
  for (const id of ['a', 'b', 'c']) obyektQosh(state, 'tenant', id, [{ nom: wording, birlik: '100м2', kod: 'Е11-01-011-2', bolim: ['Полы'] }]);
  const { fayllar } = await paketla(kompaktla(state, null), null, { qatlam: 'kompaniya', kompaniya: companyId, qurildi: '2026-12-01' });
  vi.stubGlobal('fetch', (url: string) => {
    const params = new URL(url, 'https://synthetic.test').searchParams;
    if (!params.has('kompaniya_id')) return new Promise<Response>(() => undefined);
    const bytes = fayllar.get(params.get('f')!);
    return Promise.resolve(bytes ? new Response(Uint8Array.from(bytes).buffer) : new Response(null, { status: 404 }));
  });
  const channel = await openWorker();
  await channel.onmessage({ data: query });
  expect(channel.postMessage.mock.calls[0][0].natija[0].nomzodlar[0].id).toBe(expected);
});

it('does not wait for history on a code search and budgets only one wait for text searches', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('fetch', () => new Promise<Response>(() => undefined));
  const channel = await openWorker();
  await channel.onmessage({ data: { ...query, id: 0, ishlar: [{ qidiruv: ['Е11-01-011-2'], birlik: '100м2' }] } });
  expect(channel.postMessage.mock.calls[0][0].natija[0].nomzodlar[0].id).toBe('2');
  const textMatch = channel.onmessage({ data: query });
  expect(channel.postMessage).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(250);
  await textMatch;
  await channel.onmessage({ data: { ...query, id: 2 } });
  expect(channel.postMessage.mock.calls.slice(1).map(([response]) => response.natija[0].nomzodlar[0].id)).toEqual(['1', '1']);
});

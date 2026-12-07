import { afterEach, expect, it, vi } from 'vitest';
import { StudioMoslashFonda, type MoslashKirish } from './studio-moslash-fonda';
import { avtoTanlov, type IshMoslashSorovi, type MoslashKatalog } from './worker';

class Port {
  static current: Port;
  onmessage?: (event: { data: unknown }) => void;
  postMessage = vi.fn<(message: MoslashKirish) => void>();
  terminate = vi.fn();
  constructor() { Port.current = this; }
}

afterEach(() => vi.unstubAllGlobals());
const catalog: MoslashKatalog = {
  allWorks: () => [{ id: 'w', code: 'Е6-1-1', name: 'БЕТОННАЯ ПОДГОТОВКА', unitCode: '100 М3',
    collection: null, section: null, subsection: null, tableCode: null }],
  tableLabel: () => 'БЕТОН',
  unit: () => ({ text: '100 М3', scale: '100', base: 'м3', observations: 1, status: 'OBSERVED', variants: [] }),
};
const input: IshMoslashSorovi = { id: 'target', qidiruv: ['E6-1-1'], birlik: 'м3' };

it('sends the catalogue once and resolves batched worker results without rerunning matching on the page', async () => {
  vi.stubGlobal('Worker', Port);
  const client = new StudioMoslashFonda(catalog, 17);
  const port = Port.current;
  const first = port.postMessage.mock.calls[0][0];
  expect(first).toMatchObject({ paket: { kompaniyaId: 17, tables: ['БЕТОН'], units: new Map([['100 М3', catalog.unit('100 М3')]]) } });
  const result = avtoTanlov(catalog, input);
  for (const id of [1, 2]) {
    const pending = client.mosla([input], [], null);
    expect(port.postMessage).toHaveBeenLastCalledWith({ id, ishlar: [input], qoshni: [], xotira: null });
    port.onmessage?.({ data: { id, natija: [result] } });
    expect(await pending).toEqual([result]);
  }
  expect(port.postMessage).toHaveBeenCalledTimes(3);
  client.yop();
});

it('retires all pending results when the company or catalogue changes', async () => {
  vi.stubGlobal('Worker', Port);
  const old = new StudioMoslashFonda(catalog, 17);
  const oldPort = Port.current;
  const pending = old.mosla([input], [], null);
  old.yop();
  const next = new StudioMoslashFonda(catalog, 18);
  const newPort = Port.current;
  const fresh = next.mosla([input], [], null);
  oldPort.onmessage?.({ data: { id: 1, natija: ['retired'] } });
  newPort.onmessage?.({ data: { id: 1, natija: [null] } });
  expect(await pending).toEqual([null]);
  expect(await fresh).toEqual([null]);
  expect(oldPort.terminate).toHaveBeenCalledOnce();
  expect(newPort.postMessage.mock.calls[0][0]).toMatchObject({ paket: { kompaniyaId: 18 } });
  next.yop();
});

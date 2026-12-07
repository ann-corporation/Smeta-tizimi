import type { MoslashChiqish, MoslashKirish, MoslashPaket } from './studio-moslash-fonda';
import { avtoTanlov, moslashOl, tajribaKerak, type MoslashKatalog } from './worker';
import { tajribaYukla } from './tajriba-yukla';

let catalog: MoslashKatalog | null = null;
let tajriba: ReturnType<typeof tajribaYukla> | null = null;

function open(p: MoslashPaket): MoslashKatalog {
  const labels = new Map(p.works.map((work, index) => [work.id, p.tables[index]]));
  return { allWorks: () => p.works, tableLabel: id => labels.get(id) ?? null,
    collectionTitle: code => p.titles.get(code) ?? null, unit: code => p.units.get(code) ?? null,
    ...(p.basis ? { sourceBasis: code => p.basis!.get(code)! } : {}) };
}

self.onmessage = async (event: MessageEvent<MoslashKirish>) => {
  const message = event.data;
  if ('paket' in message) {
    catalog = open(message.paket);
    tajriba = tajribaYukla(message.paket.kompaniyaId);
    return;
  }
  const { id, ishlar, qoshni, xotira } = message;
  try {
    const source = catalog;
    const history = tajriba;
    let learned = null;
    if (source && history && ishlar.some(tajribaKerak)) {
      moslashOl(source);
      learned = await history.kut();
    }
    self.postMessage({ id, natija: source && source === catalog
      ? ishlar.map(ish => avtoTanlov(source, ish, qoshni, 20, xotira, learned)) : null } satisfies MoslashChiqish);
  } catch {
    self.postMessage({ id, natija: null } satisfies MoslashChiqish);
  }
};

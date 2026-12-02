import type { NormWork } from '../catalog-extraction/norm-catalog';
import type { UnitEntry } from '../catalog-extraction/norm-shards';
import type { UnitBasis } from '../smeta-studio/model';
import type { Xotira } from './norm-xotira';
import { tajribaYukla } from './tajriba-yukla';
import { avtoTanlov, tajribaKerak, type AvtoNatija, type IshMoslashSorovi, type MoslashKatalog, type QoshniIsh } from './worker';

export type MoslashPaket = {
  kompaniyaId: number;
  works: NormWork[];
  tables: Array<string | null>;
  titles: Map<string | null, string | null>;
  units: Map<string | null, UnitEntry | null>;
  basis: Map<string | null, UnitBasis> | null;
};
export type MoslashKirish = { paket: MoslashPaket } | {
  id: number; ishlar: IshMoslashSorovi[]; qoshni: QoshniIsh[]; xotira: Xotira | null;
};
export type MoslashChiqish = { id: number; natija: Array<AvtoNatija | null> | null };

function paketla(catalog: MoslashKatalog, kompaniyaId: number): MoslashPaket {
  const works = catalog.allWorks!();
  const titles = new Map<string | null, string | null>();
  for (const collection of new Set(works.map(work => work.collection))) {
    titles.set(collection, catalog.collectionTitle?.(collection) ?? null);
    if (collection?.startsWith('Е')) {
      const normalized = 'E' + collection.slice(1);
      titles.set(normalized, catalog.collectionTitle?.(normalized) ?? null);
    }
  }
  const codes = [...new Set(works.map(work => work.unitCode))];
  return { kompaniyaId, works, tables: works.map(work => catalog.tableLabel(work.id)), titles,
    units: new Map(codes.map(code => [code, catalog.unit(code)])),
    basis: catalog.sourceBasis ? new Map(codes.map(code => [code, catalog.sourceBasis!(code)])) : null };
}

/** One matching instance per Studio company/draft/catalogue scope. */
export class StudioMoslashFonda {
  private readonly catalog: MoslashKatalog;
  private readonly company: number;
  private port: Worker | null = null;
  private closed = false;
  private seq = 0;
  private tajriba: ReturnType<typeof tajribaYukla> | null = null;
  private pending = new Map<number, (result: MoslashChiqish['natija']) => void>();

  constructor(catalog: MoslashKatalog, company: number) {
    this.catalog = catalog;
    this.company = company;
    if (!catalog.allWorks) return;
    try {
      this.port = new Worker(new URL('./studio-moslash.worker.ts', import.meta.url), { type: 'module' });
      this.port.onmessage = (event: MessageEvent<MoslashChiqish>) => this.pending.get(event.data.id)?.(event.data.natija);
      this.port.onerror = this.port.onmessageerror = () => this.stopPort();
      this.port.postMessage({ paket: paketla(catalog, company) } satisfies MoslashKirish);
    } catch {
      this.stopPort();
    }
  }

  private stopPort() {
    this.port?.terminate();
    this.port = null;
    for (const settle of this.pending.values()) settle(null);
  }

  yop() {
    this.closed = true;
    this.stopPort();
  }

  async mosla(ishlar: IshMoslashSorovi[], qoshni: QoshniIsh[], xotira: Xotira | null): Promise<Array<AvtoNatija | null>> {
    if (!ishlar.length) return [];
    const port = this.port;
    if (port) {
      const id = ++this.seq;
      const natija = await new Promise<MoslashChiqish['natija']>(resolve => {
        const timer = setTimeout(() => this.stopPort(), 25_000);
        this.pending.set(id, result => {
          clearTimeout(timer);
          this.pending.delete(id);
          resolve(result);
        });
        try { port.postMessage({ id, ishlar, qoshni, xotira } satisfies MoslashKirish); }
        catch { this.stopPort(); }
      });
      if (natija) return natija;
    }
    if (this.closed || !this.catalog.allWorks) return ishlar.map(() => null);
    let learned = null;
    if (ishlar.some(tajribaKerak)) {
      this.tajriba ??= tajribaYukla(this.company);
      learned = await this.tajriba.kut();
    }
    if (this.closed) return ishlar.map(() => null);
    return ishlar.map(ish => avtoTanlov(this.catalog, ish, qoshni, 20, xotira, learned));
  }
}

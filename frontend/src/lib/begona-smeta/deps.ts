import { narxKatalogi } from '../narx-katalog/price-remote';
import { NormLibraryCatalog } from '../catalog-extraction/norm-library';
import { faylniOqiVaTahlilQil } from './oqish';
import { narxManbasiniYasa, type NarxManba } from './narx';
import type { NormaManba } from './norma';
import { normaManbasiniYasa } from './norma-manba';
import type { FaylFaktlari } from './turlar';

/** Tashqi bog'liqliklar (testda almashtiriladi). */
export interface BegonaDeps {
  oqi: (bytes: Uint8Array, nom: string) => Promise<FaylFaktlari>;
  narxManbasi: () => Promise<NarxManba>;
  normaManbasi: () => Promise<NormaManba>;
}
export const HAQIQIY: BegonaDeps = {
  oqi: faylniOqiVaTahlilQil,
  narxManbasi: async () => narxManbasiniYasa(await narxKatalogi()),
  normaManbasi: async () => normaManbasiniYasa(await NormLibraryCatalog.open()),
};


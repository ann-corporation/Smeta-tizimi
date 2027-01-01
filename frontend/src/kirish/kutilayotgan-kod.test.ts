import { beforeEach, describe, expect, it } from 'vitest';
import { KOMPANIYA_TAKLIF_KALIT, QOSHIL_KALIT, TELEFON_TAKLIF_KALIT, ULASH_KALIT, kodniEslab, kodniUnut, kutilayotganYol } from './kutilayotgan-kod';

beforeEach(() => sessionStorage.clear());
describe('kutilayotgan taklif: kirgandan keyin havola o‘zi qayta ochiladi', () => {
  it('to‘rt xil havola; telefon tokenida katta-kichik harf saqlanadi', () => {
    expect(kutilayotganYol()).toBeNull();
    for (const [k, v, y] of [[QOSHIL_KALIT, 'abcd-efgh', '/qoshil/ABCD-EFGH'], [KOMPANIYA_TAKLIF_KALIT, 'ABCD', '/kompaniya-taklif/ABCD'], [ULASH_KALIT, 'ABCD', '/ulash/ABCD'],
      [TELEFON_TAKLIF_KALIT, 'aB_c-D1', '/taklif/aB_c-D1'], [TELEFON_TAKLIF_KALIT, 'kod', '/taklif']] as const) {
      kodniEslab(k, v); expect(kutilayotganYol()).toBe(y);
      expect(sessionStorage.length).toBe(1); // oxirgi ochilgan havola amalda, eskisi unutiladi
    }
    kodniUnut(TELEFON_TAKLIF_KALIT); expect(kutilayotganYol()).toBeNull();
  });
  it('begona belgilar manzilga tushmaydi', () => { kodniEslab(TELEFON_TAKLIF_KALIT, '../..//evil?x=1'); expect(kutilayotganYol()).toBe('/taklif/evilx1'); });
});

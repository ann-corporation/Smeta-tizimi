import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { QOBIQ_BOLIMLAR } from './reestr';
import { BOLIM_IKON, BOLIM_IKON_NOMI } from './ikonlar';

/** Sayt rail belgilari Windows/Android `QIcons.kt` dagi lucide nomlari bilan BIR xil bo'lishi shart (paritet). */
describe('qobiq ikonlari (lucide, QIcons.kt bilan mos)', () => {
  const kt = readFileSync(resolve(__dirname, '../../../android-native/ui-common/src/commonMain/kotlin/uz/anncorp/qurai/ui/icons/QIcons.kt'), 'utf8');
  it('har bir nom QIcons.kt da bor', () => {
    for (const nom of new Set(Object.values(BOLIM_IKON_NOMI))) expect(kt, nom).toContain(`val ${nom}: ImageVector`);
  });
  it('xarita to‘liq: har kod uchun belgi va QIcons nomi', () => {
    expect(Object.keys(BOLIM_IKON).sort()).toEqual(Object.keys(BOLIM_IKON_NOMI).sort());
  });
  it('reestrdagi har bo‘limning ikoni bor va reestr elgi si QIcons nomi (emoji emas)', () => {
    for (const b of QOBIQ_BOLIMLAR) {
      expect(BOLIM_IKON[b.kod], b.kod).toBeTruthy();
      expect(b.belgi, b.kod).toBe(BOLIM_IKON_NOMI[b.kod]);
    }
  });
});
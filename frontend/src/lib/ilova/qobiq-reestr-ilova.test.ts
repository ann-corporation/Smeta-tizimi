import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/**
 * Windows/Android (Kotlin :shared) yangi qobiqning bo'lim, obyekt tab va Asboblar ro'yxatini sayt bilan BIR XIL o'qiydi:
 * `src/qobiq/qobiq-reestr.json` `android-native/shared/src/main/resources/qobiq/` ga `scripts/qobiq-reestr-ilova.mjs` bilan nusxalanadi.
 * Reestr o'zgarib nusxa yangilanmasa shu test yiqiladi (ilovalar saytdan orqada qolmasin).
 */
describe('qobiq-reestr (Windows/Android nusxasi)', () => {
  it('ilova nusxasi src/qobiq/qobiq-reestr.json bilan bayt-bayt mos', () => {
    const script = resolve(__dirname, '../../../scripts/qobiq-reestr-ilova.mjs');
    let chiqish = '';
    try { execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' }); }
    catch (e) { chiqish = String((e as { stderr?: string }).stderr ?? e); }
    expect(chiqish).toBe('');
  });
});

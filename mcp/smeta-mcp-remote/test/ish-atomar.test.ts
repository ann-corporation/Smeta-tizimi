import { describe, expect, it } from 'vitest';
import { havolalarYig } from '../src/doira';
import { kattaOzgarish, MASOFAVIY_TOOLLAR, yozishArgs } from '../src/siyosat';

describe('ish + resurslar atomar toollar (MCP 1-bosqich)', () => {
  const nomlar = ['ish_olib_tashla', 'norma_ozgartir', 'ish_qosh'];
  it('masofaviy ro\'yxatda, yozuvchi, dry_run standart true; tasdiqsiz haqiqiy yozuv rad', () => {
    for (const n of nomlar) {
      const t = MASOFAVIY_TOOLLAR.find((x) => x.nom === n)!;
      expect(t, n).toBeTruthy(); expect(t.yozadi).toBe(true);
      expect(yozishArgs(t, { obyekt_id: 1 })).toMatchObject({ haqiqiy: false, args: { dry_run: true } });
      expect(yozishArgs(t, { obyekt_id: 1, dry_run: false })).toHaveProperty('xato');
      expect(yozishArgs(t, { obyekt_id: 1, dry_run: false, tasdiq: true })).toMatchObject({ haqiqiy: true });
    }
  });
  it('doira: ish/keyin/nusxa qator idlari tenant tekshiruviga tushadi', () => {
    const h = havolalarYig('ish_olib_tashla', { akt_id: 5, ish_idlar: [11, 12] });
    expect([...h.akt]).toEqual([5]); expect([...h.qator]).toEqual([11, 12]);
    const g = havolalarYig('ish_qosh', { obyekt_id: 3, bolim_id: 7, keyin_qator_id: 8, nusxa_qator_id: 9, ish: { hajm: 1 } });
    expect([...g.qator].sort()).toEqual([7, 8, 9]);
    const n = havolalarYig('norma_ozgartir', { ish_qator_id: 4, resurslar: [{ qator_id: 5, norma: 1 }], akt_id: 2 });
    expect([...n.qator].sort()).toEqual([4, 5]);
  });
  it('xavf chegarasi: 30 dan ortiq ish / 60 dan ortiq resurs — rad', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
    expect(kattaOzgarish('ish_olib_tashla', { ish_idlar: ids(30) })).toBeNull();
    expect(kattaOzgarish('ish_olib_tashla', { ish_idlar: ids(31) })).toMatch(/chegarasi 30/);
    expect(kattaOzgarish('norma_ozgartir', { resurslar: ids(61) })).toMatch(/chegarasi 60/);
  });
});

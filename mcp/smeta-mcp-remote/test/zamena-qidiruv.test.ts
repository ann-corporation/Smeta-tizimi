import { describe, expect, it } from 'vitest';
import { havolalarYig } from '../src/doira';
import { kattaOzgarish, MASOFAVIY_TOOLLAR, OQISH, yozishArgs } from '../src/siyosat';

describe('ish_top va zamena (MCP 2-bosqich) masofaviy siyosat', () => {
  it('ish_top — faqat o\'qish ro\'yxatida (yozuvchi emas); zamena — yozuvchi, dry_run standart true, tasdiqsiz haqiqiy yozuv rad', () => {
    const top = MASOFAVIY_TOOLLAR.find((x) => x.nom === 'ish_top')!;
    expect(top).toBeTruthy(); expect(top.yozadi).toBe(false); expect(OQISH.some((x) => x.nom === 'ish_top')).toBe(true);
    const z = MASOFAVIY_TOOLLAR.find((x) => x.nom === 'zamena')!;
    expect(z).toBeTruthy(); expect(z.yozadi).toBe(true);
    expect(yozishArgs(z, { obyekt_id: 1, asl_qator_id: 2 })).toMatchObject({ haqiqiy: false, args: { dry_run: true } });
    expect(yozishArgs(z, { obyekt_id: 1, asl_qator_id: 2, dry_run: false })).toHaveProperty('xato');
    expect(yozishArgs(z, { obyekt_id: 1, asl_qator_id: 2, dry_run: false, tasdiq: true })).toMatchObject({ haqiqiy: true });
  });
  it('doira: asl/nusxa qator, akt va bo\'lim idlari tenant tekshiruviga tushadi (ish_top va zamena)', () => {
    const z = havolalarYig('zamena', { obyekt_id: 3, asl_qator_id: 7, nusxa_qator_id: 9, akt_id: 4, yangi: { nom: 'x', birlik: 'm' } });
    expect([...z.qator].sort()).toEqual([7, 9]); expect([...z.akt]).toEqual([4]); expect([...z.obyekt]).toEqual([3]);
    const t = havolalarYig('ish_top', { obyekt_id: 3, matn: 'beton', bolim_id: 8, akt_id: 5 });
    expect([...t.qator]).toEqual([8]); expect([...t.akt]).toEqual([5]);
  });
  it('xavf chegarasi: zamena yangi ish tarkibi 60 dan oshmasin', () => {
    const r = (n: number) => Array.from({ length: n }, (_, i) => ({ nom: `r${i}` }));
    expect(kattaOzgarish('zamena', { resurslar: r(60) })).toBeNull();
    expect(kattaOzgarish('zamena', { resurslar: r(61) })).toMatch(/chegarasi 60/);
  });
});

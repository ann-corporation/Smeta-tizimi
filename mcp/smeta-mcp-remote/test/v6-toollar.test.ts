import { describe, expect, it } from 'vitest';
import { MASOFAVIY_TOOLLAR, OQISH, SUPERADMIN_MASOFAVIY, SUPERADMIN_OQISH, TAQIQLANGAN, yozishArgs } from '../src/siyosat';
import { havolalarYig } from '../src/doira';

describe('v6 (0.6.0) toollar masofada', () => {
  it('smeta_audit, bilim_oqish — o\'qish; bilim_yoz — yozuvchi; tizim_tadqiqot faqat superadmin ro\'yxatida', () => {
    const nomlar = MASOFAVIY_TOOLLAR.map((t) => t.nom);
    expect(new Set(nomlar).size).toBe(nomlar.length);
    for (const n of ['smeta_audit', 'bilim_oqish']) expect(OQISH.some((t) => t.nom === n && !t.yozadi)).toBe(true);
    expect(MASOFAVIY_TOOLLAR.find((t) => t.nom === 'bilim_yoz')!.yozadi).toBe(true);
    expect(nomlar).not.toContain('tizim_tadqiqot');
    expect(SUPERADMIN_OQISH.some((t) => t.nom === 'tizim_tadqiqot' && !t.yozadi)).toBe(true);
    expect(SUPERADMIN_MASOFAVIY.some((t) => t.nom === 'tizim_tadqiqot')).toBe(true);
    for (const n of ['smeta_audit', 'bilim_oqish', 'bilim_yoz', 'tizim_tadqiqot', 'smeta_excel']) expect(TAQIQLANGAN).not.toContain(n);
    expect(nomlar).not.toContain('smeta_excel');
  });
  it('bilim_yoz: dry_run:false uchun tasdiq:true majburiy', () => {
    const t = MASOFAVIY_TOOLLAR.find((x) => x.nom === 'bilim_yoz')!;
    expect('xato' in yozishArgs(t, { dry_run: false })).toBe(true);
    expect('xato' in yozishArgs(t, { dry_run: false, tasdiq: true })).toBe(false);
    expect((yozishArgs(t, {}) as { haqiqiy: boolean }).haqiqiy).toBe(false);
  });
  it('doira: obyekt_id va kompaniya_id tenant tekshiruviga tushadi', () => {
    expect([...havolalarYig('smeta_audit', { obyekt_id: 9 }).obyekt]).toEqual([9]);
    expect([...havolalarYig('bilim_oqish', { kompaniya_id: 3 }).kompaniya]).toEqual([3]);
    expect([...havolalarYig('bilim_yoz', { kompaniya_id: 3, amal: 'xotira' }).kompaniya]).toEqual([3]);
  });
});

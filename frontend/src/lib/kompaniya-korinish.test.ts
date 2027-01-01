import { describe, expect, it } from 'vitest';
import { MATRITSA_ROLLAR, MATRITSA_RUXSATLAR, rolBor, rolSanoq, ruxsatGuruhi, ruxsatMatritsa, ruxsatTuri } from './kompaniya-korinish';

describe('ruxsat matritsasi', () => {
  it('har ruxsat aynan bir guruhda; platforma ruxsatlari va superadmin/admin kirmaydi', () => {
    const g = ruxsatMatritsa();
    expect(g.flatMap((x) => x.ruxsatlar).sort()).toEqual([...MATRITSA_RUXSATLAR].sort());
    expect(MATRITSA_RUXSATLAR.some((p) => p.startsWith('control.global'))).toBe(false);
    expect(MATRITSA_ROLLAR).not.toContain('superadmin');
    expect(MATRITSA_ROLLAR).not.toContain('admin');
    expect(g.map((x) => x.kod)).toEqual(['kompaniya', 'sozlama', 'loyiha', 'hujjat', 'moliya', 'f2', 'smeta']);
  });
  it('guruh va tur', () => {
    expect(ruxsatGuruhi('object.write')).toBe('loyiha');
    expect(ruxsatGuruhi('narx.read')).toBe('smeta');
    expect(ruxsatTuri('f2.read')).toBe('korish');
    expect(ruxsatTuri('f2.approve')).toBe('amal');
  });
  it('lavozim sanog‘i ROLE_PERMISSIONS dan', () => {
    expect(rolBor('boss', 'f2.approve')).toBe(true);
    expect(rolBor('kuzatuvchi', 'f2.approve')).toBe(false);
    const b = rolSanoq('boss');
    expect(b.korish + b.amal).toBe(b.jami);
    const k = rolSanoq('kuzatuvchi');
    expect(k.amal).toBe(0);
    expect(k.korish).toBeGreaterThan(0);
  });
});

import { debitorSvodlar, loyihaChizigi } from './shartnoma-zanjir-korinish';
describe('loyihaChizigi', () => {
  const sv = (summa: number | null, f3: number, tolov: number) => ({ joriy: { summa, manba: summa == null ? 'nomalum' as const : 'shartnoma' as const, ds: null, asl: summa }, f3: f3 * 100, tolov: tolov * 100, f2: 0 });
  it('summasi ma’lum shartnomalar yig‘iladi, noma’lumi sanaladi', () => {
    const c = loyihaChizigi([sv(1000, 400, 100), sv(null, 50, 0)]);
    expect([c.shartnoma, c.f3, c.tolov, c.nomalum, c.soni]).toEqual([1000, 450, 100, 1, 2]);
    expect(c.qolgan).toBe(550);
  });
  it('subpudrat shartnomasi (biz to‘laymiz) buyurtmachi bilan hisobga qo‘shilmaydi', () => {
    const bosh = { ...sv(1000, 400, 100), shartnoma: { asosiy: true } }, sub = { ...sv(300, 200, 50), shartnoma: { asosiy: false } };
    const c = loyihaChizigi(debitorSvodlar([bosh, sub]));
    expect([c.shartnoma, c.f3, c.tolov, c.soni]).toEqual([1000, 400, 100, 1]);
    expect(loyihaChizigi(debitorSvodlar([sub])).shartnoma).toBe(300);
  });
  it('hammasi noma’lum — foiz null', () => {
    expect(loyihaChizigi([sv(null, 10, 0)]).foiz).toBeNull();
    expect(loyihaChizigi([]).shartnoma).toBeNull();
  });
});

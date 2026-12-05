import { describe, expect, it } from 'vitest';
import { bildirishnomaHavolasi } from './bildirishnoma-matn';

describe('tomon.* bildirishnomasi aniq hujjatni ochadi', () => {
  it('taqdim (F-2/AOSR) qabul qiluvchida Kelgan ro‘yxatida ochiladi', () => {
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.taqdim', parametrlar: { taqdim_id: 42, aloqa_id: 7 } })).toBe('/admin/taqdimlar?id=42');
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.izoh', parametrlar: { taqdim_id: '42' } })).toBe('/admin/taqdimlar?id=42');
  });
  it('qaror va qaytarish yuborgan tomonda Yuborilgan ro‘yxatida ochiladi', () => {
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.qaror', parametrlar: { taqdim_id: 9 } })).toBe('/admin/taqdimlar?id=9&yonalish=yuborilgan');
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.qaytarish', parametrlar: { taqdim_id: 9 } })).toBe('/admin/taqdimlar?id=9&yonalish=yuborilgan');
  });
  it('murojaat aniq murojaatni ochadi (taqdimdan ustun)', () => {
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.izoh', parametrlar: { murojaat_id: 5, taqdim_id: 9 } })).toBe('/admin/murojaatlar?id=5');
  });
  it('id yo‘q yoki noto‘g‘ri bo‘lsa — eski zaxira', () => {
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.taklif', parametrlar: { aloqa_id: 3 } })).toBe('/admin/murojaatlar');
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.taqdim', parametrlar: { taqdim_id: '-1' } })).toBe('/admin/murojaatlar');
    expect(bildirishnomaHavolasi({ mavzu: 'tomon.taqdim', parametrlar: { taqdim_id: 'abc' } })).toBe('/admin/murojaatlar');
  });
});

import { describe, expect, it } from 'vitest';
import { ASOSIY_OQIM_MODULLAR, ASOSIY_QADAMLAR, asosiyOqimMi, asosiyOqimTanlov, joriyQadam } from './asosiy-oqim';
import { MODUL_MAP, tanlovFiltr, tanlovTozala } from './modullarim';

describe('asosiy oqim shabloni (Smeta → Fakt → F-2 → F-3)', () => {
  it('shablon kodlari katalogda bor va doim-yadro emas', () => {
    for (const k of ASOSIY_OQIM_MODULLAR) {
      expect(MODUL_MAP[k], k).toBeTruthy();
      expect(MODUL_MAP[k].doim).toBeUndefined();
    }
  });

  it('shablon menyuni to‘rt qadamga toraytiradi, qolgan modullar yashirinadi (o‘chirilmaydi)', () => {
    const t = asosiyOqimTanlov({ tanlangan: [], tartib: [], versiya: 3 });
    const f = tanlovFiltr(t.tanlangan)!;
    for (const q of ASOSIY_QADAMLAR) expect(f(q.yol), q.yol).toBe(true);
    expect(f('/admin/smeta-studio')).toBe(true);
    expect(f('/admin/f2-reestr')).toBe(true);
    expect(f('/admin/moliya')).toBe(false);
    expect(f('/admin/tender')).toBe(false);
    expect(f('/admin/kompaniya')).toBe(true);
    expect(t.versiya).toBe(3);
    // «Hammasini ko'rsatish» bir bosishda hamma modulni qaytaradi.
    expect(tanlovFiltr(tanlovTozala(t).tanlangan)).toBeNull();
  });

  it('ruxsatsiz modul tanlovga yozilmaydi, Android ning veb bo‘lmagan kodlari saqlanadi', () => {
    const t = asosiyOqimTanlov({ tanlangan: ['jarvis', 'moliya'], tartib: ['jarvis', 'moliya'], versiya: 1 }, ['obyektlar', 'smeta', 'fakt', 'f2']);
    expect(t.tanlangan).toEqual(['jarvis', 'obyektlar', 'smeta', 'fakt', 'f2']);
    expect(t.tartib.slice(0, 4)).toEqual(['obyektlar', 'smeta', 'fakt', 'f2']);
    expect(t.tartib).toContain('jarvis');
  });

  it('asosiyOqimMi: faqat shablon va uchala bo‘g‘in bo‘lsa', () => {
    expect(asosiyOqimMi(asosiyOqimTanlov({ tanlangan: [], tartib: [], versiya: 0 }).tanlangan)).toBe(true);
    expect(asosiyOqimMi(['jarvis', 'obyektlar', 'fakt', 'f2'])).toBe(true);
    expect(asosiyOqimMi(['fakt'])).toBe(false);
    expect(asosiyOqimMi([...ASOSIY_OQIM_MODULLAR, 'moliya'])).toBe(false);
    expect(asosiyOqimMi([])).toBe(false);
    expect(asosiyOqimMi(null)).toBe(false);
  });

  it('joriy qadam sahifa yo‘lidan aniqlanadi (prefiks chegarasi bilan)', () => {
    expect(joriyQadam('/admin/obyektlar/12')).toBe(0);
    expect(joriyQadam('/admin/smeta-studio')).toBe(0);
    expect(joriyQadam('/admin/fakt')).toBe(1);
    expect(joriyQadam('/admin/f2-reestr')).toBe(2);
    expect(joriyQadam('/admin/f2/5')).toBe(2);
    expect(joriyQadam('/admin/nakopitelniy')).toBe(3);
    expect(joriyQadam('/admin/faktura')).toBe(-1);
    expect(joriyQadam('/admin/moliya')).toBe(-1);
  });
});

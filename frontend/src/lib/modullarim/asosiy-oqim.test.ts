import { describe, expect, it } from 'vitest';
import { ASOSIY_OQIM_MODULLAR, ASOSIY_QADAMLAR, QADAM_TUGMA, asosiyOqimMi, asosiyOqimTanlov, bajarilganQadamlar, joriyQadam, keyingiQadam, type QadamSanoq } from './asosiy-oqim';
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

describe('birinchi qadamlar: bajarilgan qadamlar va keyingi amal', () => {
  const s = (o: Partial<QadamSanoq> = {}): QadamSanoq => ({ obyektSoni: 0, smetaBor: false, f2Soni: 0, f3Soni: 0, ...o });

  it('bo‘sh ish joyida keyingi qadam — smeta yuklash', () => {
    const b = bajarilganQadamlar(s());
    expect(b).toEqual({ smeta: false, fakt: false, f2: false, f3: false });
    expect(ASOSIY_QADAMLAR[keyingiQadam(b)].kod).toBe('smeta');
  });

  it('obyekt bor, smeta yo‘q — hali smeta qadami', () => {
    expect(bajarilganQadamlar(s({ obyektSoni: 1 })).smeta).toBe(false);
  });

  it('smeta yuklangach keyingi qadam — fakt', () => {
    const b = bajarilganQadamlar(s({ obyektSoni: 1, smetaBor: true }));
    expect(ASOSIY_QADAMLAR[keyingiQadam(b)].kod).toBe('fakt');
  });

  it('F-2 bor — smeta va fakt bajarilgan, keyingi qadam F-3', () => {
    const b = bajarilganQadamlar(s({ obyektSoni: 1, f2Soni: 1 }));
    expect(b).toEqual({ smeta: true, fakt: true, f2: true, f3: false });
    expect(ASOSIY_QADAMLAR[keyingiQadam(b)].kod).toBe('f3');
  });

  it('hammasi bajarilgan — keyingi qadam yo‘q (-1)', () => {
    expect(keyingiQadam(bajarilganQadamlar(s({ obyektSoni: 2, smetaBor: true, f2Soni: 3, f3Soni: 1 })))).toBe(-1);
  });

  it('har qadamning tugma matni bor', () => {
    for (const q of ASOSIY_QADAMLAR) expect(QADAM_TUGMA[q.kod]).toBeTruthy();
  });
});

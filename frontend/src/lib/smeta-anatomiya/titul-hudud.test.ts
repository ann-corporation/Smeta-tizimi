import { describe, expect, it } from 'vitest';
import { matndanHudud, titulHududi } from './titul-hudud';

describe('titul hududi', () => {
  it('bitta katakdan hudud', () => {
    expect(matndanHudud('Навоийская область, г. Навои, ул. Янги')).toBe('navoiy');
    expect(matndanHudud('Ташкентская область, Зангиатинский район')).toBe('toshkent_vil');
    expect(matndanHudud('г. Ташкент, Чиланзар')).toBe('toshkent_sh');
    expect(matndanHudud('Farg‘ona viloyati')).toBe('fargona');
    expect(matndanHudud('Строительство школы')).toBeNull();
    expect(matndanHudud('Самарканд — Бухара')).toBeNull();   // ikki hudud — noaniq
  });
  it('titul qatorlaridan yagona taklif, manba bilan', () => {
    const r = titulHududi([['ЛОКАЛЬНАЯ СМЕТА'], ['Наименование стройки: Школа', 'Адрес: Самаркандская обл., г. Самарканд'], [1, 'Земляные работы']]);
    expect(r).toMatchObject({ hudud: 'samarqand', qator: 2 });
    expect(r?.matn).toContain('Самаркандская');
  });
  it('har xil hududlar yoki yo‘q — taklif yo‘q (taxmin qilinmaydi)', () => {
    expect(titulHududi([['Самаркандская обл.'], ['Бухарская обл.']])).toBeNull();
    expect(titulHududi([['Земляные работы'], [1, 2, 3]])).toBeNull();
  });
  it('titul tashqarisidagi (25-qatordan keyingi) matn hisobga olinmaydi', () => {
    const rows: unknown[][] = Array.from({ length: 30 }, () => ['x']);
    rows[28] = ['Навоийская область'];
    expect(titulHududi(rows)).toBeNull();
  });
});

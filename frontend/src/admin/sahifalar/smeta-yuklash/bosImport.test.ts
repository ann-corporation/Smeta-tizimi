import { describe, expect, it } from 'vitest';
import { bosHujjatSababi, bosImportKamchilikMatni, nolQatorMi } from './bosImport';
import { tanlanganLrvVaraqlaridanDaraxtQur } from '../SmetaYuklaNative';
import { f2FaylOqiCore, type F2ColumnConfig, type SheetGrid } from '../../../lib/f2-import-parse';

/**
 * 2026-12-14 hodisasi regressiyasi (anonim fixture, haqiqiy foydalanuvchi fayli EMAS): sarlavha va ustunlar bor,
 * lekin ish qatorlari o'qiladigan shaklda emas -> daraxt bo'sh. Bunday import jim o'tmasligi, podval/sverka token
 * yechmasligi kerak.
 */
const FAQAT_SARLAVHA: SheetGrid = [
  ['НАИМЕНОВАНИЕ ОБЪЕКТА: ТЕСТ'],
  ['ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № 01-01'],
  ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 'КОЛ-ВО'],
  [null, null, null, null, 'НА ЕДИНИЦУ', 'ПО ПРОЕКТУ'],
  [1, 2, 3, 4, 5, 6],
];

describe('Bo‘sh import himoyasi', () => {
  it('ish qatori bo‘lmagan varaqdan bo‘sh daraxt chiqadi (import bloklanishi kerak)', () => {
    const d = f2FaylOqiCore(FAQAT_SARLAVHA);
    const cols: F2ColumnConfig = 'cols' in d ? d.cols : ({} as F2ColumnConfig);
    const tree = tanlanganLrvVaraqlaridanDaraxtQur([{ name: 'LRV', rows: FAQAT_SARLAVHA, cols }]);
    expect(tree).toHaveLength(0);
  });

  it('0 yoki noma‘lum qator soni muvaffaqiyat emas', () => {
    expect(nolQatorMi(0)).toBe(true);
    expect(nolQatorMi(null)).toBe(true);
    expect(nolQatorMi(undefined)).toBe(true);
    expect(nolQatorMi(Number.NaN)).toBe(true);
    expect(nolQatorMi(1)).toBe(false);
    expect(nolQatorMi(1536)).toBe(false);
  });

  it('bo‘sh hujjat uchun rad sababi bor (token yechilmaydi), to‘la hujjat uchun yo‘q', () => {
    expect(bosHujjatSababi(0)).toMatch(/token yechilmaydi/);
    expect(bosHujjatSababi(3)).toBeNull();
  });

  it('kamchilik matni fayl va varaq nomini o‘z ichiga oladi va qisqartiriladi', () => {
    const m = bosImportKamchilikMatni({ fayl: 'fayl.xlsx', varaqlar: ['LRV', 'RES'], sabab: 'LRV bo‘sh' });
    expect(m).toContain('fayl.xlsx');
    expect(m).toContain('LRV, RES');
    expect(bosImportKamchilikMatni({ sabab: 'x'.repeat(2000) }).length).toBeLessThanOrEqual(600);
  });
});

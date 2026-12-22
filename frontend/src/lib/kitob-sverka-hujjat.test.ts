import { describe, expect, it } from 'vitest';
import { sverkaHujjatXlsx } from './lrv-res-sverka-export';
import { lrvResSverka } from './smeta-anatomiya/sverka';
import { kitobSverkasi } from './smeta-anatomiya/kitob-sverka';
import { hujjatTekshir } from './hujjat-yozuvchi';
import type { Resurs, VaraqAnatomiyasi } from './smeta-anatomiya/turlar';

// Sintetik, qo'lda hisoblangan: ish summasi 4 000,00; resurslar 2 000 + 2 000 + «ПРОЧИЕ» 500 = 4 500 → farq +500,00.
// Fayl jami «ИТОГО ПРЯМЫЕ ЗАТРАТЫ» 3 000,00 → tizim 4 000,00 − 3 000,00 = +1 000,00.
const m = (qator: number) => ({ fayl: 'f.xlsx', varaq: 'LRV', qator });
const r = (qator: number, xom: string, birlik: string, hajm: number | null, narx: number | null, summa: number): Resurs =>
  ({ tartib: String(qator), kod: null, xom, birlik, normaBirlikka: null, hajm, narx, summa, guruh: null, manzil: m(qator) });
const lrv: VaraqAnatomiyasi = {
  fayl: 'f.xlsx', varaq: 'LRV', rol: 'lrv', rolDalil: [], ustunlar: null, titul: [], sarlavhalar: [], vedomost: [], review: [],
  jamilar: [{ xom: 'ИТОГО ПРЯМЫЕ ЗАТРАТЫ', qiymat: 3000, manzil: m(40) }],
  ishlar: [{ tartib: '1', shifr: 'S1', xom: 'ИШ-1', birlik: 'шт', hajm: null, narx: null, summa: 4000, sarlavha: null, manzil: m(10),
    resurslar: [r(11, 'Труд', 'ЧЕЛ-Ч', 10, 200, 2000), r(12, 'Кирпич', 'ТЫС', 2, 1000, 2000), r(13, 'ПРОЧИЕ МАТЕРИАЛЫ', 'СУМ', null, null, 500)] }],
};

describe('Сверка — итоги файла (WP-21) hujjatga qo‘shiladi', () => {
  const kitob = kitobSverkasi([lrv], []);
  const s = lrvResSverka([lrv], []);
  const opsiya = { obyektNomi: 'Объект', lrvManba: 'f.xlsx / LRV', resManba: 'x', sana: '2026-12-22' };

  it('kitob berilsa: ikki yangi ro‘yxat, tiyingacha farq va manzil; $ va keshsiz formula yo‘q', () => {
    const { bytes } = sverkaHujjatXlsx(s, { ...opsiya, kitob });
    const t = hujjatTekshir(bytes);
    expect(t.taqiqlangan).toEqual([]);
    expect(t.dollarFormulalar).toEqual([]);
    expect(t.matnlar.some((x) => x.startsWith('РАСХОЖДЕНИЯ ИТОГОВ ФАЙЛА И РАСЧЁТА СИСТЕМЫ (1)'))).toBe(true);
    expect(t.matnlar.some((x) => x.startsWith('ИТОГ ПОЗИЦИИ НЕ РАВЕН СУММЕ РЕСУРСОВ (1)'))).toBe(true);
    const bandlar = t.matnlar.join('\n');
    expect(bandlar).toMatch(/в файле 3.000,00, расчёт 4.000,00, разница 1.000,00/);
    expect(bandlar).toMatch(/сумма ресурсов 4.500,00, разница 500,00/);
    expect(bandlar).toContain('LRV, стр. 10');
  });

  it('kitob berilmasa: hujjat avvalgidek (yangi ro‘yxatlar yo‘q)', () => {
    const t = hujjatTekshir(sverkaHujjatXlsx(s, opsiya).bytes);
    expect(t.matnlar.some((x) => x.startsWith('РАСХОЖДЕНИЯ ИТОГОВ'))).toBe(false);
    expect(t.matnlar.some((x) => x.startsWith('ИТОГ ПОЗИЦИИ'))).toBe(false);
  });
});

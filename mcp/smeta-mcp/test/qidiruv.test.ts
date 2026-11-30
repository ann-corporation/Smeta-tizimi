/** Aqlli qidiruv yadrosi (MCP 2-bosqich): toza funksiyalar. Ma'lumotlar SUN'IY. */
import { describe, expect, it } from 'vitest';
import { baholash, birXilNom, kodKalit, likeAndozalar, masofa, sorovTayyorla } from '../src/qidiruv';

const ball = (q: string, kod: string | null, nom: string | null) => baholash(sorovTayyorla(q), kod, nom)?.ball ?? 0;

describe('qidiruv: lotin/kirill, qisqartma, shifr, xato yozuv', () => {
  it('lotin so\'rov ruscha nomni topadi (beton → бетон)', () => {
    expect(ball('beton poydevor', null, 'Устройство бетонных фундаментов')).toBeGreaterThan(50);
    expect(ball('beton', null, 'Бетон тяжелый класса В15')).toBeGreaterThanOrEqual(80);
    expect(ball('beton', null, 'Кирпичная кладка стен')).toBe(0);
  });
  it('o\'zbekcha so\'z lug\'at orqali ruscha ildizga (g\'isht → кирпич)', () => {
    expect(ball('g\'isht devor', null, 'Кладка стен из кирпича')).toBeGreaterThan(50);
  });
  it('qisqartma: жб → железобетон', () => {
    expect(ball('жб плита', null, 'Плиты железобетонные перекрытий')).toBeGreaterThan(50);
  });
  it('shifr: lotin E = kirill Е, tire/probel farqisiz; aniq shifr yuqori ball', () => {
    expect(kodKalit('Е3-1.5')).toBe(kodKalit('E3 1 5'));
    const m = baholash(sorovTayyorla('E3-1'), 'Е3-1', 'Разработка грунта');
    expect(m?.kod_mos).toBe('aniq');
    expect((m?.ball ?? 0)).toBeGreaterThanOrEqual(96);
    expect(baholash(sorovTayyorla('310-100'), 'С310-1005', 'Перевозка грунта')?.kod_mos).toBe('ichida');
  });
  it('xato yozuvga chidamli (армтура → арматура), lekin begona so\'zni topmaydi', () => {
    expect(ball('армтура', null, 'Арматура класса А-III')).toBeGreaterThan(50);
    expect(ball('армтура', null, 'Бетон тяжелый')).toBe(0);
  });
  it('raqam — aynan: М200 ≠ М300; hamma so\'z kerak (3+ so\'zda kamida 60%)', () => {
    expect(ball('бетон м300', null, 'Бетон тяжелый М200')).toBeLessThan(ball('бетон м200', null, 'Бетон тяжелый М200'));
    expect(ball('асфальт щебень песок цемент', null, 'Асфальтобетонное покрытие')).toBe(0);
  });
  it('reyting: aniq/qisqa nom uzun nomdan yuqori; izoh «nima uchun mos» bor', () => {
    const q = sorovTayyorla('кабель');
    const a = baholash(q, null, 'Кабель силовой')!; const b = baholash(q, null, 'Прокладка кабелей в трубах при количестве кабелей до 3 в траншее')!;
    expect(a.ball).toBeGreaterThanOrEqual(b.ball);
    expect(a.sabab.length).toBeGreaterThan(0);
  });
  it('likeAndozalar: ruscha va lotin muqobillar KATTA harfda, Ё→Е, wildcard tozalangan', () => {
    const a = likeAndozalar(sorovTayyorla('beton_%'));
    expect(a).toContain('%БЕТОН%');
    expect(a.every((x) => !/[_\\]/.test(x.slice(1, -1)))).toBe(true);
  });
  it('masofa chegaralangan; birXilNom marka/diametr farqini ushlaydi', () => {
    expect(masofa('арматура', 'армтура', 2)).toBe(1);
    expect(masofa('abc', 'xyz', 1)).toBeGreaterThan(1);
    expect(birXilNom('Бетон тяжелый М200', 'бетон  тяжёлый м200').bir_xil).toBe(true);
    expect(birXilNom('Бетон тяжелый М200', 'Бетон тяжелый М300').bir_xil).toBe(false);
    expect(birXilNom('Арматура d12', 'Кирпич керамический').bir_xil).toBe(false);
  });
});

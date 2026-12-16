import { describe, expect, it } from 'vitest';
import { avtoUstunlar, narxsizImportHisobi, tanlanganLrvVaraqlaridanDaraxtQur } from '../SmetaYuklaNative';
import { kitobHamrohlari } from '../../../lib/smeta-anatomiya';
import { nakrutkaPodvaliniOqi, nakrutkaVaraqlari } from '../../../lib/smeta-anatomiya/nakrutka';
import { bolimlarKorinishi } from '../../../lib/smeta-korinish';
import { faylNomuvofiqligi, oldindanKorinish } from './korinish';
import { muammolarRoyxati } from './xulosa';
import { JamiKorinish } from './Bosqichlar';
import { render, screen } from '@testing-library/react';

/**
 * 2026-12 hodisasi (Amfiteatr LRV_PLUS, anonim sintetik nusxa): ustun-raqamlar qatoridan (1|2|3…) oldin 5 ta unvon qatori
 * `rz` deb belgilangan (qurilish, obyekt, lokal, nom, ekspertiza) va hamma haqiqiy bo'limlar shu zanjir ostida qolgan
 * («1 bo'lim»); faylning pastki НАКРУТКА bloki buzuq (ИТОГО ПРЯМЫЕ = 0, ВСЕГО kichik keshlangan son).
 */
const q = (a: Katak[], tur: string | null): Katak[] => [...a, tur, ...Array(5).fill(null)];
const rzQ = (nom: string, summa: number | null = 0): Katak[] => q([nom, null, null, null, null, null, null, summa], 'rz');
const bl = (n: string, kod: string, nom: string, hajm: number, narx: number): Katak[] => q([n, kod, nom, 'М2', hajm, null, narx, hajm * narx], 'bl');
const rs = (n: string, kod: string, nom: string, hajm: number, narx: number | null): Katak[] =>
  q([n, kod, nom, 'КГ', hajm, hajm, narx, narx == null ? null : hajm * narx], 'rs');

type Katak = string | number | null;
export const SINTETIK: Katak[][] = [
  ['№', 'КОД', 'НАИМЕНОВАНИЕ', 'ЕД. ИЗМ.', 'ҲАЖМ (ед)', 'ҲАЖМ (жами)', 'НАРХ (1 ед)', 'СУММА', 'ТИП', 'ЧЕЛ', 'МАШ', 'МАТ', 'ОБ', 'БЕЗ СКЛАД', 'М/К', 'ПРОВОД', 'Факт объем', 'Остатка объем', 'Забран на Ф2', 'Остатка Ф2'],
  [null, null, null, null, null, null, null, 10000, 'ЖАМИ', 3000, 0, 7000, 0, 0],
  rzQ('НАИМЕНОВАНИЕ СТРОЙКИ: ТЕСТ'),
  rzQ('НАИМЕНОВАНИЕ ОБЪЕКТА: ТЕСТ'),
  rzQ('ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № 01-02'),
  rzQ('АРХИТЕКТУРНАЯ ЧАСТЬ'),
  rzQ('ОТКОРРЕКТИРОВАННО ПО ЗАМЕЧАНИЯМ ЭКСПЕРТИЗЫ'),
  [...['ОСНОВАНИЕ: ', null, null, null, null, null, null, null], null, ...Array(5).fill(null)],
  ['№№', 'ОБОСНОВАНИЕ', 'НАИМЕНОВАНИЕ РАБОТ И РЕСУРСОВ', 'ЕД.ИЗМ', 0, null, null, null, null, null, null, null, null, null],
  [null, null, null, null, 0, 0, null, null, null, null, null, null, null, null],
  [1, 2, 3, 4, 5, 6, null, null, null, null, null, null, null, null],
  rzQ('РАЗДЕЛ: ДВЕРИ'),
  rzQ('ДВЕРИ', 3000),
  bl('1', 'E9-1', 'УСТАНОВКА ДВЕРЕЙ', 10, 100),
  rs('1.1', '000001', 'ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ', 2, 1000),
  rs('1.2', '000002', 'ЗАТРАТЫ ТРУДА МАШИНИСТОВ', 1, 0),
  rs('1.3', '000003', 'ДВЕРЬ МЕТАЛЛИЧЕСКАЯ', 1, 1000),
  rzQ('РАЗДЕЛ: ПОЛЫ'),
  rzQ('ПОЛЫ ТИП-1', 4000),
  bl('2', 'E11-1', 'УСТРОЙСТВО ПОЛОВ', 20, 100),
  rs('2.1', '000010', 'ЦЕМЕНТ', 4, 500),
  rs('2.2', '000011', 'ПЕСОК', 5, null),
  rs('2.3', '000012', 'ЩЕБЕНЬ', 6, null),
  ['🧮 НАКРУТКА ZANJIRI', '%', 'СУММА', null, null, null, null, null],
  ['ИТОГО ПРЯМЫЕ ЗАТРАТЫ', null, 0],
  ['ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ (В Т.Ч. СОЦСТРАХ 12%)', null, 3000],
  ['ЗАТРАТЫ МАШИН И МЕХАНИЗМОВ', null, 0],
  ['МАТЕРИАЛЫ', null, 7000],
  ['ИТОГО', null, 100],
  ['НДС 12%', 12, 12],
  ['ВСЕГО СТОИМОСТЬ СТРОИТЕЛЬСТВА В ТЕКУЩИХ ЦЕНАХ', null, 112],
];
const SINTETIK_RS_SUMMA = 2 * 1000 + 0 + 1000 + 4 * 500; // 5000 (ИТОГО ПРЯМЫЕ = 0 bo'lgan faylda)

const manba = () => ({ name: 'LRV', rows: SINTETIK, cols: avtoUstunlar(SINTETIK, 'LRV') });
const daraxt = () => tanlanganLrvVaraqlaridanDaraxtQur([manba()]);
const podval = () => {
  const kitob = { fayl: 'x', varaqlar: [{ nom: 'LRV', rows: SINTETIK }] };
  const h = kitobHamrohlari(kitob);
  return nakrutkaPodvaliniOqi(kitob, { varaqlar: nakrutkaVaraqlari(kitob, { varaqlar: h.varaqlar, asosiyLrv: null, dublikat: [] }, ['LRV']) });
};

describe('unvon qatorlari (rz) bo‘lim emas', () => {
  it('haqiqiy bo‘limlar ildiz bo‘ladi; unvon zanjiri va «ОСНОВАНИЕ:» daraxtga kirmaydi', () => {
    const tree = daraxt();
    expect(tree.map((n) => n.nom)).toEqual(['РАЗДЕЛ: ДВЕРИ', 'РАЗДЕЛ: ПОЛЫ']);
    const rzNomlar: string[] = [];
    const yur = (n: { type: string; nom?: string; children?: unknown[] }) => { if (n.type === 'rz') rzNomlar.push(n.nom ?? ''); (n.children as typeof tree | undefined)?.forEach(yur); };
    tree.forEach(yur);
    expect(rzNomlar).toEqual(['РАЗДЕЛ: ДВЕРИ', 'ДВЕРИ', 'РАЗДЕЛ: ПОЛЫ', 'ПОЛЫ ТИП-1']);
    expect(rzNomlar.join('|')).not.toMatch(/СТРОЙКИ|ОБЪЕКТА|ВЕДОМОСТЬ|ОСНОВАНИЕ|ЭКСПЕРТИЗЫ|АРХИТЕКТУРНАЯ/);
  });

  it('bolimlarKorinishi: unvon zanjiri bitta bo‘limga aylantirmaydi (2 ta bo‘lim ko‘rinadi, hech biri yo‘qolmaydi)', () => {
    const b = bolimlarKorinishi(daraxt() as never);
    expect(b.map((x) => x.nom)).toEqual(['РАЗДЕЛ: ДВЕРИ', 'РАЗДЕЛ: ПОЛЫ']);
    expect(b.map((x) => x.ishSoni)).toEqual([1, 1]);
  });

  it('hech bir ish va resurs yo‘qolmaydi', () => {
    const s = { bl: 0, res: 0 };
    const yur = (n: { type: string; children?: unknown[] }) => { if (n.type === 'bl') s.bl++; else if (n.type !== 'rz') s.res++; (n.children as never[] | undefined)?.forEach(yur); };
    daraxt().forEach(yur);
    expect(s).toEqual({ bl: 2, res: 6 });
  });

  it('ma’lumot ustun-raqamlardan oldin boshlansa (rz keyin bl) — hech narsa unvon deb tashlanmaydi', () => {
    const rows = SINTETIK.filter((_, i) => i !== 9 && i !== 10 && i !== 8 && i !== 7); // ustun-raqamlar qatori yo'q
    const tree = tanlanganLrvVaraqlaridanDaraxtQur([{ name: 'LRV', rows, cols: avtoUstunlar(rows, 'LRV') }]);
    expect(tree).toHaveLength(1); // eski xulq: unvon zanjiri ildiz
  });
});

describe('fayl jami buzuq bo‘lsa — qatorlardan hisoblangan jami asos', () => {
  it('ИТОГО ПРЯМЫЕ = 0 va kichik ВСЕГО: ziddiyat topiladi, tizim jami qatorlardan', () => {
    const oq = podval();
    const k = oldindanKorinish(daraxt(), oq);
    expect(k.resursSumma).toBe(SINTETIK_RS_SUMMA);
    expect(k.faylPryamye).toBe(0);
    expect(k.faylVsego).toBe(112);
    expect(k.faylNomuvofiq).not.toBeNull();
    expect(k.faylNomuvofiq?.sabablar).toEqual(['pryamye', 'vsego']);
    expect(k.faylNomuvofiq?.tizimPryamye).toBe(SINTETIK_RS_SUMMA);
  });

  it('ogohlantirishda ikkala raqam ham bor', () => {
    const k = oldindanKorinish(daraxt(), podval());
    const m = muammolarRoyxati({ lrvTanlanmagan: false, narxsiz: 0, resursJami: 0, vedomostChiqarildi: 0, tekisVaraqlar: [], tushunilmadiVaraq: 0, faylNomuvofiq: k.faylNomuvofiq });
    const x = m.find((y) => y.kalit === 'fayl-jami-nomuvofiq');
    expect(x).toBeDefined();
    expect(x?.matn).toContain('5');
    expect((x?.tafsilot ?? []).join(' ')).toMatch(/112/);
    expect((x?.tafsilot ?? []).join(' ')).toMatch(/5\s?000,00/);
  });

  it('JamiKorinish: buzuq fayl jami asosiy raqam sifatida ko‘rsatilmaydi', () => {
    render(<JamiKorinish k={oldindanKorinish(daraxt(), podval())} />);
    const matn = screen.getByTestId('yuklash-jami').textContent ?? '';
    expect(matn).toContain('To‘g‘ri xarajat (ustamasiz) + QQS 12%');
    expect(matn).not.toContain('Fayldagi jami');
    expect(screen.getByTestId('fayl-jami-nomuvofiq').textContent).toMatch(/112,00/);
  });

  it('mos fayl: ziddiyat yo‘q, fayl jami ko‘rsatiladi (regressiya himoyasi)', () => {
    const k = oldindanKorinish(
      [{ type: 'rz', children: [{ type: 'rs', summa: 1000 }] }],
      { holat: 'topildi', koeffitsientlar: { 'НДС': 12 }, qatorlar: [{ kod: 'pryamye', summa: 1000, masshtab: 1 }, { kod: 'vsego', summa: 1500, masshtab: 1 }] },
    );
    expect(k.faylNomuvofiq).toBeNull();
    render(<JamiKorinish k={k} />);
    expect(screen.getByTestId('yuklash-jami').textContent).toContain('Fayldagi jami');
    expect(screen.queryByTestId('fayl-jami-nomuvofiq')).toBeNull();
  });

  it('chegara 0,5 %: ВСЕГО resurs+QQS dan 0,4 % kam — ziddiyat emas; 0,6 % kam — ziddiyat', () => {
    expect(faylNomuvofiqligi(1000, 1120, null, 1120 * 0.996, null)).toBeNull();
    expect(faylNomuvofiqligi(1000, 1120, null, 1120 * 0.994, null)?.sabablar).toEqual(['vsego']);
  });
});

describe('narxsiz hisobi: fayldagi bo‘sh narxlar = narxsiz + mashinist mehnati', () => {
  it('mashinist mehnati narxsizga kirmaydi, alohida (normativ) sanaladi', () => {
    // narx=0 va summa=0: 1.2 «ЗАТРАТЫ ТРУДА МАШИНИСТОВ» (normativ); 2.2, 2.3: narx yo'q (narxsiz)
    expect(narxsizImportHisobi(daraxt())).toEqual({ jami: 6, narxsiz: 2, normativ: 1 });
  });

  it('muammolar: normativ qatorlar alohida info, jami 212 = 85 + 127 kabi yig‘indi tafsilotda', () => {
    const m = muammolarRoyxati({ lrvTanlanmagan: false, narxsiz: 85, normativSoni: 127, resursJami: 1259, vedomostChiqarildi: 0, tekisVaraqlar: [], tushunilmadiVaraq: 0 });
    const x = m.find((y) => y.kalit === 'narxsiz-normativ');
    expect(x?.ton).toBe('info');
    expect((x?.tafsilot ?? []).join(' ')).toContain('212');
  });
});
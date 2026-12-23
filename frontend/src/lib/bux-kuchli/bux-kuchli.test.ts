import { describe, expect, it } from 'vitest';
import { yigindi2 } from '../hisob-yadro';
import { davrHisobla } from './davr-tekshir';
import { davrNamuna, obyektA, uchFoydaNamuna } from './namuna.fixture';
import { kopriqYopildi, uchFoydaHisobla, type UchObyektXom } from './uch-foyda';

const bitta = (o: UchObyektXom, jurnal_bor = true) => uchFoydaHisobla({ ...uchFoydaNamuna(), jurnal_bor, obyektlar: [o] }).obyektlar[0];
const summalar = (q: { id: string; summa: number }[] | null) => Object.fromEntries((q ?? []).map((x) => [x.id, x.summa]));

describe('uch foyda ko‘prigi', () => {
  it('har farq bitta qatorda, yig‘indisi tiyinigacha', () => {
    const o = bitta(obyektA());
    expect([o.rahbar.foyda, o.sahifa.foyda, o.daftar.foyda]).toEqual([-150, 279.9, -300]);
    expect(summalar(o.qatorlar12)).toEqual({ hujjat: -200, ombor: 400, kochgan: 200, xarajat_yoq: 50, ustama: -20.1 });
    expect(summalar(o.qatorlar23)).toEqual({ daftar_ustama: 20.1, daftar_material: -600 });
    expect(yigindi2([-150, ...o.qatorlar12!.map((x) => x.summa)])).toBe(279.9);
    expect(kopriqYopildi(o.farq12, o.qatorlar12) && kopriqYopildi(o.farq23, o.qatorlar23)).toBe(true);
  });
  it('M-29 siz chiqqan material va narx usuli qolgan farqda ko‘rinadi, yashirilmaydi', () => {
    const x = obyektA(); x.jurnal = { daromad: 1000, xarajat: 670.1, kesim: { 'ЧЕЛ': 300, 'МАТ': 350, NAK: 20.1 } };
    const o = bitta(x); expect(summalar(o.qatorlar12).material).toBe(50); expect(kopriqYopildi(o.farq12, o.qatorlar12)).toBe(true);
  });
  it('material xarajatlar jadvalidan olinsa, ombor qatori ko‘prikka kirmaydi (ikki marta sanalmaydi)', () => {
    const x = obyektA(); x.rahbar.mat_manba = 'bux'; const o = bitta(x);
    expect(summalar(o.qatorlar12)).toMatchObject({ material: 600 }); expect(summalar(o.qatorlar12).ombor).toBeUndefined(); expect(kopriqYopildi(o.farq12, o.qatorlar12)).toBe(true);
  });
  it('jurnal yuritilmasa ikkinchi raqam F-2 va xarajat jadvalidan, uchinchisi noma’lum', () => {
    const x = obyektA(); x.kutilmoqda = null; x.daftar.foyda_b = null; x.jurnal = { daromad: null, xarajat: null, kesim: {} };
    const o = bitta(x, false);
    expect(o.sahifa.foyda).toBe(850); expect(o.daftar.foyda).toBeNull(); expect(o.daftar.sabab).toContain('yuritilmaydi'); expect(o.qatorlar23).toBeNull();
    expect(summalar(o.qatorlar12)).toEqual({ ombor: 400, kochgan: 200, material: 400 }); expect(kopriqYopildi(o.farq12, o.qatorlar12)).toBe(true);
  });
  it('noma’lum raqam nolga aylanmaydi: sabab aytiladi, farq hisoblanmaydi', () => {
    const n = uchFoydaHisobla(uchFoydaNamuna()); const b = n.obyektlar.find((o) => o.id === 2)!;
    expect([b.rahbar.foyda, b.sahifa.foyda, b.daftar.foyda, b.farq12, b.qatorlar12]).toEqual([null, null, null, null, null]);
    expect(b.xulosa).toContain('F-2'); expect(n.obyektlar[0].id).toBe(1); expect([n.farqliSoni, n.solishtirilmaganSoni]).toEqual([1, 1]);
    expect(n.bosh).toContain('1 ta obyektda'); expect(n.omborMatni).toContain('500');
  });
  it('bo‘sh kompaniya', () => { expect(uchFoydaHisobla({ ...uchFoydaNamuna(), obyektlar: [] }).obyektlar).toEqual([]); });
  it('buzilgan ko‘prik ushlanadi', () => { expect(kopriqYopildi(10, [{ id: 'ombor', nom: '', izoh: '', summa: 9.99, yol: null }])).toBe(false); });
});

describe('oyni yopishdan oldin', () => {
  it('qolgan, noma’lum, ma’lumot va toza alohida; noma’lum 0 emas', () => {
    const n = davrHisobla(davrNamuna());
    expect(n.bosh).toContain('2 ta ish'); expect(n.qoldi.map((b) => b.kod)).toEqual(['PROVODKASIZ', 'KIRIM_NARXSIZ']); expect(n.qoldi[0].ost).toBe('xarajat: 2, M-29: 1');
    expect(n.nomalum.map((b) => [b.kod, b.soni, b.ost])).toEqual([['USTAMA', null, 'Qoidasi hali kiritilmagan']]); expect(n.malumot.map((b) => b.kod)).toEqual(['KOCHIRISH_QOIDASIZ']); expect(n.toza).toHaveLength(2);
  });
  it('tekshirib bo‘lmagan band bor — «tayyor» deyilmaydi', () => {
    const x = davrNamuna(); x.bandlar = x.bandlar.filter((b) => b.soni == null); expect(davrHisobla(x).bosh).toContain('tekshirib bo‘lmadi');
    x.bandlar = [{ kod: 'F2_F3SIZ', soni: 0 }]; expect(davrHisobla(x).bosh).toContain('tayyor');
  });
});

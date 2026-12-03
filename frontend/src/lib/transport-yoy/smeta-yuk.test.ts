import { describe, expect, it } from 'vitest';
import { daraxtResurslari, transportVaraqOqi, transportVaraqmi, transportYoyYuki, type VaraqGrid } from './varaq';
import { smetaTransportTaklifi, taklifniOchir, taklifniOl, taklifniSaqla, TAKLIF_UMRI_MS, type Ombor } from './smeta-yuk';

const TRANSPORT: VaraqGrid = [
  ['Расчёт затрат транспорта'], [],
  ['Наименование материалов', 'Ед.изм', 'Кол-во', 'Кол-во (тн)', 'Дальность возки (км)', 'Грузооборот тн.км.', 'Стоимость тн.км', 'Стоимость всего'],
  ['ГПС ПЕСЧАНО-ГРАВИЙНАЯ СМЕСЬ', 'м3', 100, 150, 10, 1500, 1000, 1500000],
  ['Итого', null, null, null, null, 1500, null, 1500000],
];
const LRV: VaraqGrid = [['Наименование', 'Кол-во'], ['работа', 1]];
const TREE = [{ uid: 'a', type: 'rz', nom: 'Р', children: [{ uid: 'b', type: 'bl', nom: 'Ish', children: [{ uid: 'c', type: 'mat', nom: 'ГПС ПЕСЧАНО-ГРАВИЙНАЯ СМЕСЬ', kod: 'С12303', bir: 'м3' }] }] }];

/** ESKI (f2-moslash ichidagi inline tsikl, #742) — YANGI umumiy funksiya bilan natija aynan bir xil bo'lishi shart. */
function eski(sheets: Array<{ name: string; rows: VaraqGrid }>, tree: unknown, asosiy: string) {
  for (const sh of sheets) {
    if (sh.name === asosiy || !transportVaraqmi(sh.name, sh.rows)) continue;
    const v = transportVaraqOqi(sh.rows);
    if (v) return { varaq: sh.name, ...transportYoyYuki(v, daraxtResurslari(tree)) };
  }
  return undefined;
}

class Xotira implements Ombor {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

describe('smetaTransportTaklifi: OLD-vs-NEW (f2-moslash inline tsikli)', () => {
  const kitob = [{ name: 'ЛРВ', rows: LRV }, { name: 'Трансп.', rows: TRANSPORT }];
  it('transport varag\'i bor — aynan bir xil yuk', () => {
    const yangi = smetaTransportTaklifi(kitob, TREE, ['ЛРВ']);
    expect(yangi).toEqual(eski(kitob, TREE, 'ЛРВ'));
    expect(yangi?.varaq).toBe('Трансп.');
    expect(yangi?.qatorlar[0]).toMatchObject({ zichlik: 1.5, km: 10, kodlar: ['С12303'] });
    expect(yangi?.tkm_narx).toBe(1000);
  });
  it('transport varag\'i yo\'q — null (eski: undefined)', () => {
    expect(smetaTransportTaklifi([{ name: 'ЛРВ', rows: LRV }], TREE, ['ЛРВ'])).toBeNull();
    expect(eski([{ name: 'ЛРВ', rows: LRV }], TREE, 'ЛРВ')).toBeUndefined();
  });
  it('LRV sifatida o\'qilgan varaq transport deb olinmaydi', () => {
    expect(smetaTransportTaklifi([{ name: 'Трансп.', rows: TRANSPORT }], TREE, ['Трансп.'])).toBeNull();
  });
});

describe('taklif ombori', () => {
  const taklif = smetaTransportTaklifi([{ name: 'Трансп.', rows: TRANSPORT }], TREE)!;
  it('saqlash → olish (obyekt bo\'yicha), ochirish', () => {
    const o = new Xotira();
    expect(taklifniSaqla(o, 7, taklif, 'smeta.xlsx', 1000)).toBe(true);
    const r = taklifniOl(o, 7, 2000)!;
    expect(r.fayl).toBe('smeta.xlsx');
    expect(r.yuk.varaq).toBe('Трансп.');
    expect(r.yuk.qatorlar).toHaveLength(1);
    expect(taklifniOl(o, 8, 2000)).toBeNull();
    taklifniOchir(o, 7);
    expect(taklifniOl(o, 7, 2000)).toBeNull();
  });
  it('24 soatdan eski yoki buzilgan — null va o\'chiriladi', () => {
    const o = new Xotira();
    taklifniSaqla(o, 7, taklif, null, 1000);
    expect(taklifniOl(o, 7, 1000 + TAKLIF_UMRI_MS + 1)).toBeNull();
    expect(o.m.size).toBe(0);
    o.setItem('t2-transport-taklif:7', '{buzuq');
    expect(taklifniOl(o, 7)).toBeNull();
  });
  it('guruhsiz taklif / noto\'g\'ri obyekt / ombor yo\'q — saqlanmaydi', () => {
    const o = new Xotira();
    expect(taklifniSaqla(o, 7, { ...taklif, qatorlar: [] }, null)).toBe(false);
    expect(taklifniSaqla(o, 0, taklif, null)).toBe(false);
    expect(taklifniSaqla(null, 7, taklif, null)).toBe(false);
    expect(o.m.size).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { kategoriyaJamilari, lrvPlusFaylBaytlari, lrvPlusQatorlarniHisobla } from './lrv-plus-export';
import { nakrutkaKat } from './nakrutka-podval';
import type { T2Qator } from '../api/supabase';

function qator(p: Partial<T2Qator> & { id: number; tartib: number; tur: string }): T2Qator {
  return {
    id: p.id, obyekt_id: 1, obyekt: null, kompaniya_id: 1, ota_id: p.ota_id ?? null, daraja: p.daraja ?? 0, tartib: p.tartib,
    tur: p.tur, kod: p.kod ?? null, nom: p.nom ?? null, birlik: p.birlik ?? null, hajm: p.hajm ?? null, narx: p.narx ?? null,
    summa: p.summa ?? null, kat: p.kat ?? null, narx_usul: null, qoshimcha: null, zamena: null, d1: null, d2: null, d3: null,
    xom_qator: null, yangilandi: null, manba_id: null, versiya: 1, raqam: null, norma: p.norma ?? null,
  };
}

/** ESKI (PR oldingi) kategoriya jami — taqqoslash uchun nusxa. */
function eski(hisob: { tur: string; kat: string | null; summaQiymat: number | null }[]) {
  const katYigindi: Record<string, number> = { 'ЧЕЛ': 0, 'МАШ': 0, 'МАТ': 0, 'ОБ': 0, 'КАБ': 0, 'М/К': 0 };
  const katQatorSoni: Record<string, number> = { 'ЧЕЛ': 0, 'МАШ': 0, 'МАТ': 0, 'ОБ': 0, 'КАБ': 0, 'М/К': 0 };
  for (const q of hisob) {
    const nk = nakrutkaKat(q.kat) ?? '';
    if (new Set(['rs', 'mat', 'ob']).has(q.tur) && nk in katYigindi) { katQatorSoni[nk] += 1; katYigindi[nk] += q.summaQiymat ?? 0; }
  }
  return { katYigindi, katQatorSoni };
}

const bargi = (kat: string, summaQiymat: number | null, tur = 'rs') => ({ tur, kat, summaQiymat });

describe('kategoriyaJamilari: eski vs yangi', () => {
  it('hammasi ma\'lum: yig\'indi va qator soni aynan eski bilan bir xil, noma\'lum 0', () => {
    const h = [bargi('ЧЕЛ', 100.5), bargi('ЧЕЛ', 0), bargi('МАТ', 250, 'mat'), bargi('ОБ', 7.25, 'ob'), { tur: 'bl', kat: 'ЧЕЛ', summaQiymat: 999 }, bargi('', 5)];
    const o = eski(h); const n = kategoriyaJamilari(h);
    expect(n.yigindi).toEqual(o.katYigindi);
    expect(n.qatorSoni).toEqual(o.katQatorSoni);
    expect(Object.values(n.nomalum).every((x) => x === 0)).toBe(true);
  });
  it('summasiz barg: yig\'indi o\'zgarmaydi (eski bilan bir xil), lekin noma\'lum soni ko\'rinadi', () => {
    const h = [bargi('МАТ', 100, 'mat'), bargi('МАТ', null, 'mat'), bargi('МАТ', null, 'mat')];
    const o = eski(h); const n = kategoriyaJamilari(h);
    expect(n.yigindi).toEqual(o.katYigindi); expect(n.qatorSoni).toEqual(o.katQatorSoni);
    expect(n.nomalum['МАТ']).toBe(2); expect(n.qatorSoni['МАТ']).toBe(3);
  });
});

describe('LRV_PLUS J..O ЖАМИ: noma\'lum izohi', () => {
  const DARAXT: T2Qator[] = [
    qator({ id: 1, tartib: 1, tur: 'rz', nom: 'R' }),
    qator({ id: 2, tartib: 2, tur: 'bl', daraja: 1, ota_id: 1, kod: 'K1', nom: 'Ish', birlik: 'm3', hajm: 10 }),
    qator({ id: 3, tartib: 3, tur: 'rs', daraja: 2, ota_id: 2, nom: 'Ishchi', birlik: 'ЧЕЛ-Ч', hajm: 5, narx: 100, summa: 500, kat: 'ЧЕЛ' }),
    qator({ id: 4, tartib: 4, tur: 'mat', daraja: 2, ota_id: 2, nom: 'Narxsiz material', birlik: 'kg', hajm: 5, narx: null, summa: null, kat: 'МАТ' }),
  ];
  it('butunlay noma\'lum kategoriya — bo\'sh katak + izoh; qisman/ma\'lum kategoriya raqami o\'zgarmaydi', async () => {
    const bytes = await lrvPlusFaylBaytlari(DARAXT, 'Null sinov', []);
    const XLSX = await import('xlsx-js-style');
    const ws = XLSX.read(bytes, { type: 'array' }).Sheets['LRV_PLUS'];
    const hisob = lrvPlusQatorlarniHisobla(DARAXT);
    expect(hisob.find((q) => q.nom === 'Narxsiz material')!.summaQiymat).toBeNull();
    expect(ws['J3'].v).toBe(500); // ЧЕЛ — ma'lum, eskidek
    expect(ws['L3']?.v ?? '').toBe(''); // МАТ — barchasi noma'lum: 0 emas, bo'sh
    expect(ws['L3']?.f).toBeUndefined();
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes as unknown as ArrayBuffer);
    const w = wb.getWorksheet('LRV_PLUS')!;
    expect(JSON.stringify(w.getCell('L3').note)).toContain('не определена по 1 поз.');
    expect(w.getCell('J3').note).toBeFalsy();
  });
});

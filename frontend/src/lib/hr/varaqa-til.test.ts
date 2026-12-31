import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { hisobVaraqaHujjat } from './zanjir-hujjat';
import type { VaraqaQator } from './zanjir';

const q = { ism: 'Sinov Xodim', lavozim: 'usta', kun_ishlagan: 20, norma_kun: 22, baza: 1000, bonus: 0, jarima: 0, hisoblangan: 1000, ndfl: 120, inps: 1, sof: 879 } as unknown as VaraqaQator;
const matn = (til?: 'uz' | 'ru', eskirgan = false) => {
  const k = XLSX.read(hisobVaraqaHujjat({ kompaniya: 'Sinov', oy: '2026-12', tasdiqlangan: true, q, ulush: null, eskirgan, til }), { type: 'array' });
  return JSON.stringify(XLSX.utils.sheet_to_json(k.Sheets[k.SheetNames[0]], { header: 1 }));
};

describe('hisob varaqasi tili', () => {
  it('o‘zbekcha', () => { expect(matn('uz')).toContain('HISOB VARAQASI'); expect(matn('uz')).toContain('dekabr 2026'); expect(matn('uz')).not.toContain('Работник'); });
  it('eskirgan ulush varaqada aytiladi', () => { expect(matn('uz', true)).toContain('qayta hisoblanmoqda'); expect(matn('ru', true)).toContain('доля пересчитывается'); expect(matn()).not.toContain('пересчитывается'); });
  it('sukut — ruscha', () => { expect(matn()).toContain('РАСЧЁТНЫЙ ЛИСТОК'); });
});

import { describe, expect, it } from 'vitest';
import { formaRaqami, rasmiyKod, royxatniAjrat, rpcQatorlar, tahrirniTekshir, RASMIY_KOD, type TahrirQator } from './forma12';
import { hisobotHujjat } from './eksport';
import type { BuxHisobot } from '../../api/t2-bux-hisob';

const hisob = (kod: string, hisoblar: string[]): TahrirQator => ({ kod, tartib: 10, nom_uz: kod, nom_ru: kod, tur: 'hisob', hisoblar, jami_kodlar: [], ishora: 1 });
const jami = (kod: string, jk: string[]): TahrirQator => ({ kod, tartib: 10, nom_uz: kod, nom_ru: kod, tur: 'jami', hisoblar: [], jami_kodlar: jk, ishora: 1 });

describe('Forma № 1 / № 2 kodlari', () => {
  it('forma raqami va rasmiy kod (noma\'lum = null, 0 emas)', () => {
    expect(formaRaqami('balans')).toBe(1);
    expect(formaRaqami('foyda_zarar')).toBe(2);
    expect(rasmiyKod('balans', 'A_JAMI')).toBe('400');
    expect(rasmiyKod('foyda_zarar', 'R8')).toBe('190');
    expect(rasmiyKod('balans', 'X_OZ')).toBeNull();
  });
  it('rasmiy kodlar forma ichida takrorlanmaydi', () => {
    for (const f of ['balans', 'foyda_zarar'] as const) {
      const v = Object.values(RASMIY_KOD[f]);
      expect(new Set(v).size).toBe(v.length);
    }
  });
});

describe('shakl tahriri tekshiruvi', () => {
  it('to\'g\'ri shakl xatosiz', () => {
    expect(tahrirniTekshir([hisob('A1', ['0100', '0200']), hisob('A2', ['0800']), jami('A_JAMI', ['A1', 'A2'])])).toEqual([]);
  });
  it('xatolar: kod, takror, hisob, jami tartibi', () => {
    expect(tahrirniTekshir([hisob('a b', ['0100'])])).toHaveLength(1);
    expect(tahrirniTekshir([hisob('A1', ['0100']), hisob('A1', ['0200'])]).length).toBeGreaterThan(0);
    expect(tahrirniTekshir([hisob('A1', ['12'])]).length).toBeGreaterThan(0);
    expect(tahrirniTekshir([hisob('A1', [])]).length).toBeGreaterThan(0);
    expect(tahrirniTekshir([jami('J', ['A1']), hisob('A1', ['0100'])]).length).toBeGreaterThan(0);
  });
  it('rpcQatorlar: tartib 10,20.., jami hisob olmaydi', () => {
    const r = rpcQatorlar([hisob('A1', ['0100']), jami('J', ['A1'])]);
    expect(r.map((x) => x.tartib)).toEqual([10, 20]);
    expect(r[1]).toMatchObject({ hisoblar: [], jami_kodlar: ['A1'] });
    expect(royxatniAjrat('2010, 2510;2010 4010')).toEqual(['2010', '2510', '4010']);
  });
});

describe('Forma № 1 / № 2 Excel', () => {
  const h = (forma: 'balans' | 'foyda_zarar'): BuxHisobot => ({
    ok: true, manba: 'jurnal', forma, dan: forma === 'balans' ? null : '2026-01-01', gacha: '2026-12-31', oz_xarita: false, xaritalanmagan: [], tekshiruv: null,
    qatorlar: [{ kod: forma === 'balans' ? 'A1' : 'R1', nom_uz: 'x', nom_ru: 'Строка', tur: 'hisob', hisoblar: ['0100'], summa: 1234.5, tekshirilsin: true }],
  });
  it('fayl nomi Forma 1/2, F-2/F-3 so\'zi yo\'q', () => {
    const a = hisobotHujjat({ kompaniya: 'Test', h: h('balans') });
    const b = hisobotHujjat({ kompaniya: 'Test', h: h('foyda_zarar') });
    expect(a.faylNomi).toContain('ФОРМА_1');
    expect(b.faylNomi).toContain('ФОРМА_2');
    expect(a.faylNomi + b.faylNomi).not.toMatch(/Ф-[23]/);
    expect(a.bytes.length).toBeGreaterThan(500);
  });
});

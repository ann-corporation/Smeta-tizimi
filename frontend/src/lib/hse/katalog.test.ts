import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GUVOHNOMA_TURLARI, HODISA_VIDLARI, ISH_TURLARI, SABABLAR, SIZ_KATALOG, talabOqi } from './katalog';

const sql = readFileSync(resolve(__dirname, '../../../../supabase/migrations/20270212014300_t2_hse_kengaytma_v1.sql'), 'utf8');
/** `_t2_hse_<nom>_v1()` funksiyasidagi array['a','b',...] ro'yxati. */
function sqlRoyxat(nom: string): string[] {
  const m = sql.match(new RegExp(`function public\\._t2_hse_${nom}_v1\\(\\)[\\s\\S]*?array\\[([^\\]]*)\\]`));
  if (!m) throw new Error(`SQL ro'yxat topilmadi: ${nom}`);
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
}

describe('HSE katalog = migratsiya kodlari', () => {
  it('ish turlari, guvohnomalar, СИЗ, hodisa turlari, sabablar — bir xil tartibda', () => {
    expect(ISH_TURLARI.map((x) => x.kod)).toEqual(sqlRoyxat('ish_turlari'));
    expect(GUVOHNOMA_TURLARI.map((x) => x.kod)).toEqual(sqlRoyxat('guvohnoma_turlari'));
    expect(SIZ_KATALOG.map((x) => x.kod)).toEqual(sqlRoyxat('siz_kodlari'));
    expect(HODISA_VIDLARI.map((x) => x.kod)).toEqual(sqlRoyxat('hodisa_turlari'));
    expect(SABABLAR.map((x) => x.kod)).toEqual(sqlRoyxat('sabablar'));
  });
  it('ish turi talablari SQL `_t2_hse_talab_v1` bilan bir xil', () => {
    const m = sql.match(/function public\._t2_hse_talab_v1[\s\S]*?\$\$([\s\S]*?)\$\$/);
    expect(m).toBeTruthy();
    const body = m![1];
    const sqlTalab = (kod: string): unknown => {
      const r = body.match(new RegExp(`when [^\\n]*'${kod}'[^\\n]*then '([^']*)'`));
      const e = body.match(/else '([^']*)'/);
      return JSON.parse((r ?? e)![1]);
    };
    for (const x of ISH_TURLARI) expect(x.talab, x.kod).toEqual(sqlTalab(x.kod));
  });
  it('har guvohnoma talabi katalogda bor; har ish turida kamida bitta chora; kodlar takrorlanmaydi', () => {
    const g = new Set(GUVOHNOMA_TURLARI.map((x) => x.kod));
    for (const x of ISH_TURLARI) {
      for (const grp of x.talab) for (const t of grp) expect(g.has(talabOqi(t).tur as never), t).toBe(true);
      expect(x.choralar.length).toBeGreaterThan(0);
      expect(new Set(x.choralar.map((c) => c.kod)).size).toBe(x.choralar.length);
    }
    expect(talabOqi('elektr_guruh:2')).toEqual({ tur: 'elektr_guruh', minGuruh: 2 });
    expect(talabOqi('tibbiy')).toEqual({ tur: 'tibbiy', minGuruh: null });
  });
  it('СИЗ muddati 1..120 oy yoki null («до износа»)', () => {
    for (const s of SIZ_KATALOG) expect(s.muddatOy === null || (Number.isInteger(s.muddatOy) && s.muddatOy >= 1 && s.muddatOy <= 120), s.kod).toBe(true);
  });
});
